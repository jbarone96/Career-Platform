import "server-only";

import type { gmail_v1 } from "googleapis";

import type {
  EmailSyncBatch,
} from "@/generated/prisma/client";

import { prisma } from "@/server/db/client";

import { GMAIL_SYNC_CONFIG } from "./gmail.constants";

import {
  GMAIL_EXECUTION_CONFIG,
  type GmailExecutionBudget,
} from "./gmail.execution";

import {
  GmailSyncError,
  getGmailErrorStatus,
  isValidSyncHistoryId,
  normalizeGmailSyncError,
} from "./gmail.sync.errors";

import {
  getActiveSyncBatch,
  getOrCreateSyncBatch,
  saveSyncDiscoveryPage,
  restartSyncDiscovery,
  recordSyncBatchFailure,
} from "./gmail.queue.repository";

import type {
  GmailSyncLease,
} from "./gmail.sync.types";

const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

interface DurableDiscoveryInput {
  gmail: gmail_v1.Gmail;
  lease: GmailSyncLease;
  historyId: string | null;
  lastSyncedAt: Date | null;
  forceFull?: boolean;
  budget: GmailExecutionBudget;
  heartbeat: () => Promise<void>;
}

interface DiscoveryPage {
  messageIds: string[];
  nextPageToken: string | null;
  endHistoryId?: string;
}

export interface DurableDiscoveryResult {
  batch: EmailSyncBatch | null;
  discoveryComplete: boolean;
  pagesDiscovered: number;
  messagesDiscovered: number;
  duplicates: number;
  hasMore: boolean;
}

function discoveryError(
  message: string,
) {
  return new GmailSyncError(
    "GMAIL_REQUEST_FAILED",
    message,
    true,
  );
}

function cursorError(
  message: string,
) {
  return new GmailSyncError(
    "INVALID_HISTORY_CURSOR",
    message,
    true,
  );
}

function validateDate(
  value: Date,
) {
  if (!Number.isFinite(value.getTime())) {
    throw discoveryError(
      "Invalid Gmail discovery date.",
    );
  }
}

function earlierDate(
  first: Date,
  second: Date,
) {
  return new Date(
    Math.min(
      first.getTime(),
      second.getTime(),
    ),
  );
}

export function buildDurableDiscoveryQuery(
  windowStartAt: Date,
  windowEndAt: Date,
): string {
  validateDate(windowStartAt);
  validateDate(windowEndAt);

  if (
    windowStartAt.getTime() >
    windowEndAt.getTime()
  ) {
    throw discoveryError(
      "Invalid Gmail discovery window.",
    );
  }

  const start =
    Math.floor(
      windowStartAt.getTime() / 1000,
    ) - 1;

  const end =
    Math.ceil(
      windowEndAt.getTime() / 1000,
    ) + 1;

  // Discover all potentially incoming messages.
  // Metadata filtering happens before full retrieval.
  return [
    `after:${start}`,
    `before:${end}`,
    "-in:spam",
    "-in:trash",
    "-in:drafts",
  ].join(" ");
}

export function getDurableInitialWindow(
  now = new Date(),
): Date {
  validateDate(now);

  return new Date(
    now.getTime() -
      GMAIL_SYNC_CONFIG.initialLookbackDays *
        DAY_MS,
  );
}

export function getDurableRecoveryWindow(
  lastSyncedAt: Date | null,
  coverageAt: Date | null,
  previousWindowStartAt: Date | null,
  now = new Date(),
): Date {
  validateDate(now);

  let start =
    getDurableInitialWindow(now);

  const overlapMs =
    GMAIL_SYNC_CONFIG.recoveryOverlapMinutes *
    MINUTE_MS;

  for (const boundary of [
    lastSyncedAt,
    coverageAt,
  ]) {
    if (!boundary) {
      continue;
    }

    validateDate(boundary);

    const candidate = new Date(
      Math.min(
        boundary.getTime(),
        now.getTime(),
      ) - overlapMs,
    );

    start = earlierDate(
      start,
      candidate,
    );
  }

  if (previousWindowStartAt) {
    validateDate(
      previousWindowStartAt,
    );

    start = earlierDate(
      start,
      previousWindowStartAt,
    );
  }

  return start;
}

/**
 * Recover a conservative coverage timestamp
 * from the most recently completed durable batch.
 *
 * Completion time alone is insufficient because
 * a batch may have been processing for hours.
 */
async function getPreviousCoverageAt(
  lease: GmailSyncLease,
  historyId: string | null,
): Promise<Date | null> {
  if (!isValidSyncHistoryId(historyId)) {
    return null;
  }

  const batch =
    await prisma.emailSyncBatch.findFirst({
      where: {
        userId: lease.userId,
        integrationId: lease.integrationId,
        status: "COMPLETED",
        endHistoryId: historyId,
      },

      orderBy: [
        { completedAt: "desc" },
        { id: "desc" },
      ],

      select: {
        windowEndAt: true,
        createdAt: true,
      },
    });

  if (!batch) {
    return null;
  }

  return batch.windowEndAt ??
    batch.createdAt;
}

async function captureHistoryAnchor(
  input: DurableDiscoveryInput,
) {
  await input.heartbeat();

  const { data } =
    await input.gmail.users.getProfile(
      {
        userId: "me",
      },
      {
        timeout:
          input.budget.requestTimeoutMs(),
        retry: false,
      },
    );

  if (
    !isValidSyncHistoryId(
      data.historyId,
    )
  ) {
    throw cursorError(
      "Gmail returned an invalid history anchor.",
    );
  }

  if (
    isValidSyncHistoryId(
      input.historyId,
    ) &&
    BigInt(data.historyId) <
      BigInt(input.historyId)
  ) {
    throw cursorError(
      "Gmail history anchor is older than the stored cursor.",
    );
  }

  return {
    historyId: data.historyId,

    // Capture after the profile request.
    // Later arrivals remain eligible for history sync.
    capturedAt: new Date(),
  };
}

async function createInitialBatch(
  input: DurableDiscoveryInput,
): Promise<EmailSyncBatch> {
  if (
    !input.forceFull &&
    isValidSyncHistoryId(
      input.historyId,
    )
  ) {
    return getOrCreateSyncBatch({
      lease: input.lease,
      mode: "INCREMENTAL",
      startHistoryId: input.historyId,
    });
  }

  const anchor =
    await captureHistoryAnchor(input);

  const coverageAt =
    await getPreviousCoverageAt(
      input.lease,
      input.historyId,
    );

  const windowStartAt =
    getDurableRecoveryWindow(
      input.lastSyncedAt,
      coverageAt,
      null,
      anchor.capturedAt,
    );

  return getOrCreateSyncBatch({
    lease: input.lease,

    mode:
      input.historyId &&
      !input.forceFull
        ? "RECOVERY"
        : "FULL",

    startHistoryId:
      isValidSyncHistoryId(
        input.historyId,
      )
        ? input.historyId
        : null,

    endHistoryId:
      anchor.historyId,

    windowStartAt,

    windowEndAt:
      anchor.capturedAt,
  });
}

function collectMessageIds(
  values: Array<
    string | null | undefined
  >,
): string[] {
  const ids = new Set<string>();

  for (const value of values) {
    if (
      typeof value !== "string" ||
      value.trim().length === 0 ||
      value.length > 256
    ) {
      throw discoveryError(
        "Gmail returned an invalid message identifier.",
      );
    }

    ids.add(value);
  }

  return [...ids];
}

async function fetchHistoryPage(
  input: DurableDiscoveryInput,
  batch: EmailSyncBatch,
): Promise<DiscoveryPage> {
  if (
    !isValidSyncHistoryId(
      batch.startHistoryId,
    )
  ) {
    throw cursorError(
      "Incremental discovery requires a valid starting cursor.",
    );
  }

  const { data } =
    await input.gmail.users.history.list(
      {
        userId: "me",

        startHistoryId:
          batch.startHistoryId,

        historyTypes: [
          "messageAdded",
        ],

        maxResults:
          GMAIL_EXECUTION_CONFIG.historyPageSize,

        pageToken:
          batch.nextPageToken ??
          undefined,
      },
      {
        timeout:
          input.budget.requestTimeoutMs(),
        retry: false,
      },
    );

  const values: Array<
    string | null | undefined
  > = [];

  for (const history of data.history ?? []) {
    for (
      const addition of
      history.messagesAdded ?? []
    ) {
      values.push(
        addition.message?.id,
      );
    }
  }

  const messageIds =
    collectMessageIds(values);

  const nextPageToken =
    data.nextPageToken ?? null;

  // Intermediate history responses may report
  // the mailbox's current cursor rather than
  // the end of the fully enumerated history.
  //
  // Only accept the cursor from the final page.
  if (nextPageToken !== null) {
    return {
      messageIds,
      nextPageToken,
    };
  }

  if (
    !isValidSyncHistoryId(
      data.historyId,
    ) ||
    BigInt(data.historyId) <
      BigInt(batch.startHistoryId)
  ) {
    throw cursorError(
      "Gmail returned an invalid ending history cursor.",
    );
  }

  return {
    messageIds,
    nextPageToken: null,
    endHistoryId: data.historyId,
  };
}

async function fetchFullPage(
  input: DurableDiscoveryInput,
  batch: EmailSyncBatch,
): Promise<DiscoveryPage> {
  if (
    !batch.windowStartAt ||
    !batch.windowEndAt ||
    !isValidSyncHistoryId(
      batch.endHistoryId,
    )
  ) {
    throw discoveryError(
      "Full discovery is missing its persistent window or anchor.",
    );
  }

  const { data } =
    await input.gmail.users.messages.list(
      {
        userId: "me",

        q: buildDurableDiscoveryQuery(
          batch.windowStartAt,
          batch.windowEndAt,
        ),

        maxResults:
          GMAIL_EXECUTION_CONFIG.discoveryPageSize,

        pageToken:
          batch.nextPageToken ??
          undefined,

        includeSpamTrash: false,
      },
      {
        timeout:
          input.budget.requestTimeoutMs(),
        retry: false,
      },
    );

  return {
    messageIds:
      collectMessageIds(
        (data.messages ?? []).map(
          (message) => message.id,
        ),
      ),

    nextPageToken:
      data.nextPageToken ?? null,

    endHistoryId:
      batch.endHistoryId,
  };
}

async function recoverExpiredHistory(
  input: DurableDiscoveryInput,
  batch: EmailSyncBatch,
): Promise<EmailSyncBatch> {
  const anchor =
    await captureHistoryAnchor(input);

  const coverageAt =
    await getPreviousCoverageAt(
      input.lease,
      input.historyId,
    );

  const previousBoundary =
    earlierDate(
      batch.createdAt,
      batch.windowStartAt ??
        batch.createdAt,
    );

  const windowStartAt =
    getDurableRecoveryWindow(
      input.lastSyncedAt,
      coverageAt,
      previousBoundary,
      anchor.capturedAt,
    );

  // Previously discovered queue items survive
  // this transition into recovery mode.
  return restartSyncDiscovery({
    lease: input.lease,
    batchId: batch.id,

    mode: "RECOVERY",

    startHistoryId:
      isValidSyncHistoryId(
        input.historyId,
      )
        ? input.historyId
        : null,

    endHistoryId:
      anchor.historyId,

    windowStartAt,

    windowEndAt:
      anchor.capturedAt,
  });
}

async function restartPagination(
  input: DurableDiscoveryInput,
  batch: EmailSyncBatch,
): Promise<EmailSyncBatch> {
  // Keep the original window and anchor.
  // Existing queue entries remain deduplicated.
  return restartSyncDiscovery({
    lease: input.lease,
    batchId: batch.id,

    mode: batch.mode,

    startHistoryId:
      batch.startHistoryId,

    endHistoryId:
      batch.mode === "INCREMENTAL"
        ? null
        : batch.endHistoryId,

    windowStartAt:
      batch.windowStartAt,

    windowEndAt:
      batch.windowEndAt,
  });
}

function isExpiredHistory(
  error: unknown,
  batch: EmailSyncBatch,
): boolean {
  if (batch.mode !== "INCREMENTAL") {
    return false;
  }

  return (
    getGmailErrorStatus(error) === 404 ||
    (
      error instanceof GmailSyncError &&
      (
        error.code === "HISTORY_EXPIRED" ||
        error.code === "INVALID_HISTORY_CURSOR"
      )
    )
  );
}

function isInvalidPagination(
  error: unknown,
  batch: EmailSyncBatch,
): boolean {
  if (!batch.nextPageToken) {
    return false;
  }

  // Only restart when an existing continuation
  // token is rejected. First-page errors are
  // surfaced instead of repeatedly retried.
  return (
    getGmailErrorStatus(error) === 400
  );
}

export async function discoverDurableGmailBatch(
  input: DurableDiscoveryInput,
): Promise<DurableDiscoveryResult> {
  let batch =
    await getActiveSyncBatch(
      input.lease,
    );

  let pagesDiscovered = 0;
  let messagesDiscovered = 0;
  let duplicates = 0;

  let restarted = false;

  const visitedTokens =
    new Set<string>();

  function result(): DurableDiscoveryResult {
    const discoveryComplete =
      batch?.status === "PROCESSING";

    return {
      batch,
      discoveryComplete,
      pagesDiscovered,
      messagesDiscovered,
      duplicates,

      hasMore:
        !discoveryComplete,
    };
  }

  if (
    batch?.status === "PROCESSING"
  ) {
    return result();
  }

  if (!input.budget.canStartRequest()) {
    return result();
  }

  try {
    if (!batch) {
      batch =
        await createInitialBatch(input);
    }

    while (
      batch.status === "DISCOVERING" &&
      pagesDiscovered <
        GMAIL_EXECUTION_CONFIG.maxDiscoveryPagesPerRun &&
      input.budget.canStartRequest()
    ) {
      await input.heartbeat();

      if (!input.budget.canStartRequest()) {
        break;
      }

      const currentToken =
        batch.nextPageToken;

      if (currentToken !== null) {
        if (
          visitedTokens.has(currentToken)
        ) {
          throw discoveryError(
            "Gmail returned a repeated pagination token.",
          );
        }

        visitedTokens.add(
          currentToken,
        );
      }

      let page: DiscoveryPage;

      try {
        page =
          batch.mode === "INCREMENTAL"
            ? await fetchHistoryPage(
                input,
                batch,
              )
            : await fetchFullPage(
                input,
                batch,
              );
      } catch (error) {
        if (restarted) {
          throw error;
        }

        if (
          isExpiredHistory(
            error,
            batch,
          )
        ) {
          if (
            !input.budget.canStartRequest()
          ) {
            break;
          }

          batch =
            await recoverExpiredHistory(
              input,
              batch,
            );

          restarted = true;
          visitedTokens.clear();

          continue;
        }

        if (
          isInvalidPagination(
            error,
            batch,
          )
        ) {
          batch =
            await restartPagination(
              input,
              batch,
            );

          restarted = true;
          visitedTokens.clear();

          continue;
        }

        throw error;
      }

      if (
        page.nextPageToken !== null &&
        (
          page.nextPageToken === currentToken ||
          visitedTokens.has(
            page.nextPageToken,
          )
        )
      ) {
        throw discoveryError(
          "Gmail returned a cyclic pagination token.",
        );
      }

      await input.heartbeat();

      const saved =
        await saveSyncDiscoveryPage({
          lease: input.lease,
          batchId: batch.id,

          expectedPageToken:
            currentToken,

          messageIds:
            page.messageIds,

          nextPageToken:
            page.nextPageToken,

          endHistoryId:
            page.endHistoryId,
        });

      batch = saved.batch;

      pagesDiscovered++;

      messagesDiscovered +=
        saved.inserted;

      duplicates +=
        saved.duplicates;

      if (
        saved.discoveryComplete
      ) {
        break;
      }
    }

    return result();
  } catch (error) {
    const normalized =
      normalizeGmailSyncError(error);

    if (
      batch &&
      normalized.code !== "LEASE_LOST"
    ) {
      try {
        await recordSyncBatchFailure(
          input.lease,
          batch.id,
          normalized.code,
        );
      } catch {
        // Preserve the original synchronization
        // error if diagnostics cannot be saved.
      }
    }

    throw normalized;
  }
}