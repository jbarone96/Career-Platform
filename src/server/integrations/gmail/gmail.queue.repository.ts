import "server-only";

import { createHash } from "node:crypto";

import { prisma } from "@/server/db/client";

import type {
  Prisma,
  EmailSyncMode,
  EmailSyncQueueStatus,
} from "@/generated/prisma/client";

import {
  GmailSyncError,
  isValidSyncHistoryId,
} from "./gmail.sync.errors";

import type {
  GmailSyncLease,
} from "./gmail.sync.types";

const ACTIVE_BATCH_KEY = "ACTIVE";

const TRANSACTION_OPTIONS = {
  maxWait: 5000,
  timeout: 15000,
};

const DISCOVERY_INSERT_CHUNK_SIZE = 500;
const MAX_QUEUE_READ_SIZE = 500;
const MAX_PAGINATION_TOKEN_HISTORY = 10000;

type Transaction = Prisma.TransactionClient;

interface CreateSyncBatchInput {
  lease: GmailSyncLease;
  mode: EmailSyncMode;
  startHistoryId?: string | null;
  endHistoryId?: string | null;
  windowStartAt?: Date | null;
  windowEndAt?: Date | null;
}

interface SaveDiscoveryPageInput {
  lease: GmailSyncLease;
  batchId: string;
  expectedPageToken: string | null;
  messageIds: string[];
  nextPageToken: string | null;
  endHistoryId?: string | null;
}

interface QueueReadInput {
  lease: GmailSyncLease;
  batchId: string;
  limit?: number;
}

interface QueueItemInput {
  lease: GmailSyncLease;
  batchId: string;
  itemId: string;
}

interface MarkQueueItemReadyInput
  extends QueueItemInput {
  receivedAt: Date;
}

interface MarkQueueItemTerminalInput
  extends QueueItemInput {
  status: "PROCESSED" | "IGNORED";
}

interface RecordQueueItemFailureInput
  extends QueueItemInput {
  errorCode: string;
}

interface RestartDiscoveryInput {
  lease: GmailSyncLease;
  batchId: string;
  mode: EmailSyncMode;
  startHistoryId?: string | null;
  endHistoryId?: string | null;
  windowStartAt?: Date | null;
  windowEndAt?: Date | null;
}

interface QueueProgress {
  pending: number;
  ready: number;
  processed: number;
  ignored: number;
  total: number;
  remaining: number;
}

function ownershipError(
  message = "Synchronization ownership changed.",
) {
  return new GmailSyncError(
    "LEASE_LOST",
    message,
    true,
  );
}

function checkpointError(
  message: string,
) {
  return new GmailSyncError(
    "SYNC_FAILED",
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

function validateCursor(
  cursor: string | null | undefined,
) {
  if (
    cursor !== null &&
    cursor !== undefined &&
    !isValidSyncHistoryId(cursor)
  ) {
    throw cursorError(
      "Invalid synchronization history cursor.",
    );
  }
}

function validateWindow(
  start: Date | null | undefined,
  end: Date | null | undefined,
) {
  if (
    start &&
    !Number.isFinite(start.getTime())
  ) {
    throw checkpointError(
      "Invalid synchronization window start.",
    );
  }

  if (
    end &&
    !Number.isFinite(end.getTime())
  ) {
    throw checkpointError(
      "Invalid synchronization window end.",
    );
  }

  if (
    start &&
    end &&
    start.getTime() > end.getTime()
  ) {
    throw checkpointError(
      "Synchronization window boundaries are invalid.",
    );
  }
}

function validateBatchBoundaries(
  input: {
    mode: EmailSyncMode;
    startHistoryId?: string | null;
    endHistoryId?: string | null;
    windowStartAt?: Date | null;
    windowEndAt?: Date | null;
  },
) {
  validateCursor(input.startHistoryId);
  validateCursor(input.endHistoryId);

  validateWindow(
    input.windowStartAt,
    input.windowEndAt,
  );

  if (input.mode === "INCREMENTAL") {
    if (
      !isValidSyncHistoryId(
        input.startHistoryId,
      )
    ) {
      throw cursorError(
        "Incremental synchronization requires a starting cursor.",
      );
    }
  } else {
    if (
      !input.windowStartAt ||
      !input.windowEndAt
    ) {
      throw checkpointError(
        "Full and recovery synchronization require a fixed discovery window.",
      );
    }

    if (
      !isValidSyncHistoryId(
        input.endHistoryId,
      )
    ) {
      throw cursorError(
        "Full and recovery synchronization require an anchor cursor.",
      );
    }
  }

  if (
    isValidSyncHistoryId(
      input.startHistoryId,
    ) &&
    isValidSyncHistoryId(
      input.endHistoryId,
    ) &&
    BigInt(input.endHistoryId) <
      BigInt(input.startHistoryId)
  ) {
    throw cursorError(
      "Synchronization cursor cannot move backwards.",
    );
  }
}

function normalizeLimit(
  limit = 100,
) {
  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > MAX_QUEUE_READ_SIZE
  ) {
    throw checkpointError(
      "Invalid synchronization queue read limit.",
    );
  }

  return limit;
}

function normalizeMessageIds(
  messageIds: string[],
) {
  for (const id of messageIds) {
    if (
      typeof id !== "string" ||
      id.trim().length === 0 ||
      id.length > 256
    ) {
      throw checkpointError(
        "Discovery returned an invalid message identifier.",
      );
    }
  }

  return [...new Set(messageIds)];
}

function hashPaginationToken(
  token: string,
): string {
  return createHash("sha256")
    .update(token, "utf8")
    .digest("hex");
}

function sanitizeErrorCode(
  errorCode: string,
) {
  return /^[A-Z0-9_]{1,64}$/.test(
    errorCode,
  )
    ? errorCode
    : "SYNC_FAILED";
}

/**
 * All queue operations acquire the integration
 * row lock before inspecting synchronization state.
 *
 * This prevents a stale worker from changing
 * queue state after losing its lease.
 */
async function lockOwnedIntegration(
  tx: Transaction,
  lease: GmailSyncLease,
) {
  await tx.$queryRaw`
    SELECT "id"
    FROM "email_integrations"
    WHERE "id" = ${lease.integrationId}
      AND "userId" = ${lease.userId}
    FOR UPDATE
  `;

  const integration =
    await tx.emailIntegration.findFirst({
      where: {
        id: lease.integrationId,
        userId: lease.userId,
        provider: "GMAIL",
        status: "ACTIVE",

        syncLeaseId: lease.leaseId,

        syncLeaseExpiresAt: {
          gt: new Date(),
        },

        ...(lease.trigger !== "MANUAL"
          ? { autoSyncEnabled: true }
          : {}),
      },
    });

  if (!integration) {
    throw ownershipError();
  }

  return integration;
}

async function withOwnedIntegration<T>(
  lease: GmailSyncLease,
  operation: (
    tx: Transaction,
  ) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(
    async (tx) => {
      await lockOwnedIntegration(
        tx,
        lease,
      );

      return operation(tx);
    },

    TRANSACTION_OPTIONS,
  );
}

async function requireActiveBatch(
  tx: Transaction,
  lease: GmailSyncLease,
  batchId: string,
) {
  const batch =
    await tx.emailSyncBatch.findFirst({
      where: {
        id: batchId,
        userId: lease.userId,
        integrationId: lease.integrationId,
        activeKey: ACTIVE_BATCH_KEY,

        status: {
          in: [
            "DISCOVERING",
            "PROCESSING",
          ],
        },
      },
    });

  if (!batch) {
    throw checkpointError(
      "Active synchronization batch was not found.",
    );
  }

  return batch;
}

async function requireQueueItem(
  tx: Transaction,
  input: QueueItemInput,
) {
  await requireActiveBatch(
    tx,
    input.lease,
    input.batchId,
  );

  const item =
    await tx.emailSyncQueueItem.findFirst({
      where: {
        id: input.itemId,
        userId: input.lease.userId,
        batchId: input.batchId,
      },
    });

  if (!item) {
    throw checkpointError(
      "Synchronization queue item was not found.",
    );
  }

  return item;
}

/**
 * Find the active batch belonging to this
 * integration and current lease.
 */
export async function getActiveSyncBatch(
  lease: GmailSyncLease,
) {
  return withOwnedIntegration(
    lease,

    async (tx) => {
      return tx.emailSyncBatch.findFirst({
        where: {
          userId: lease.userId,
          integrationId: lease.integrationId,
          activeKey: ACTIVE_BATCH_KEY,

          status: {
            in: [
              "DISCOVERING",
              "PROCESSING",
            ],
          },
        },
      });
    },
  );
}

/**
 * Create a batch only if no active batch exists.
 *
 * An interrupted batch is resumed rather than
 * replaced by a new synchronization attempt.
 */
export async function getOrCreateSyncBatch(
  input: CreateSyncBatchInput,
) {
  const { lease } = input;

  return withOwnedIntegration(
    lease,

    async (tx) => {
      const existing =
        await tx.emailSyncBatch.findFirst({
          where: {
            userId: lease.userId,
            integrationId:
              lease.integrationId,

            activeKey: ACTIVE_BATCH_KEY,

            status: {
              in: [
                "DISCOVERING",
                "PROCESSING",
              ],
            },
          },
        });

      if (existing) {
        return existing;
      }

      validateBatchBoundaries(input);

      return tx.emailSyncBatch.create({
        data: {
          userId: lease.userId,
          integrationId:
            lease.integrationId,

          mode: input.mode,
          status: "DISCOVERING",

          activeKey: ACTIVE_BATCH_KEY,

          startHistoryId:
            input.startHistoryId ?? null,

          endHistoryId:
            input.endHistoryId ?? null,

          windowStartAt:
            input.windowStartAt ?? null,

          windowEndAt:
            input.windowEndAt ?? null,

          nextPageToken: null,
        },
      });
    },
  );
}

/**
 * Persist a discovery page and its continuation
 * token in the same database transaction.
 *
 * If the transaction fails, neither the message
 * identifiers nor the checkpoint are committed.
 */
export async function saveSyncDiscoveryPage(
  input: SaveDiscoveryPageInput,
) {
  const {
    lease,
    batchId,
    expectedPageToken,
    nextPageToken,
  } = input;

  const messageIds =
    normalizeMessageIds(input.messageIds);

  validateCursor(input.endHistoryId);

  if (
    nextPageToken !== null &&
    (
      nextPageToken.length === 0 ||
      nextPageToken === expectedPageToken
    )
  ) {
    throw checkpointError(
      "Gmail returned an invalid pagination checkpoint.",
    );
  }

  return withOwnedIntegration(
    lease,

    async (tx) => {
      const batch =
        await requireActiveBatch(
          tx,
          lease,
          batchId,
        );

      if (
        batch.status !== "DISCOVERING"
      ) {
        throw checkpointError(
          "Synchronization discovery is already complete.",
        );
      }

      if (
        batch.nextPageToken !==
        expectedPageToken
      ) {
        throw checkpointError(
          "Synchronization pagination checkpoint changed.",
        );
      }

      const visitedTokenHashes = new Set(
        batch.visitedPageTokenHashes,
      );

      if (expectedPageToken !== null) {
        visitedTokenHashes.add(
          hashPaginationToken(
            expectedPageToken,
          ),
        );
      }

      if (nextPageToken !== null) {
        const nextTokenHash =
          hashPaginationToken(
            nextPageToken,
          );

        if (
          visitedTokenHashes.has(
            nextTokenHash,
          )
        ) {
          throw checkpointError(
            "Gmail returned a cyclic pagination checkpoint.",
          );
        }

        if (
          visitedTokenHashes.size >=
          MAX_PAGINATION_TOKEN_HISTORY
        ) {
          throw checkpointError(
            "Synchronization exceeded its pagination safety limit.",
          );
        }
      }

      const discoveryComplete =
        nextPageToken === null;

      const endHistoryId =
        input.endHistoryId ??
        batch.endHistoryId;

      if (
        batch.mode !== "INCREMENTAL" &&
        endHistoryId !== batch.endHistoryId
      ) {
        throw cursorError(
          "The full synchronization anchor cannot change during discovery.",
        );
      }

      if (
        discoveryComplete &&
        !isValidSyncHistoryId(endHistoryId)
      ) {
        throw cursorError(
          "Discovery cannot complete without a valid ending cursor.",
        );
      }

      if (
        isValidSyncHistoryId(
          batch.startHistoryId,
        ) &&
        isValidSyncHistoryId(endHistoryId) &&
        BigInt(endHistoryId) <
          BigInt(batch.startHistoryId)
      ) {
        throw cursorError(
          "Discovery returned a regressive history cursor.",
        );
      }

      if (
        isValidSyncHistoryId(
          batch.endHistoryId,
        ) &&
        isValidSyncHistoryId(endHistoryId) &&
        BigInt(endHistoryId) <
          BigInt(batch.endHistoryId)
      ) {
        throw cursorError(
          "Discovery cannot regress its ending cursor.",
        );
      }

      let insertedCount = 0;

      for (
        let index = 0;
        index < messageIds.length;
        index += DISCOVERY_INSERT_CHUNK_SIZE
      ) {
        const chunk = messageIds.slice(
          index,
          index + DISCOVERY_INSERT_CHUNK_SIZE,
        );

        const result =
          await tx.emailSyncQueueItem.createMany({
            data: chunk.map(
              (providerMessageId) => ({
                userId: lease.userId,
                batchId,
                providerMessageId,
                status: "PENDING",
              }),
            ),

            skipDuplicates: true,
          });

        insertedCount += result.count;
      }

      const updated =
        await tx.emailSyncBatch.update({
          where: {
            userId_id: {
              userId: lease.userId,
              id: batchId,
            },
          },

          data: {
            nextPageToken,
            endHistoryId,

            visitedPageTokenHashes: {
              set: [...visitedTokenHashes],
            },

            discoveryPages: {
              increment: 1,
            },

            lastErrorCode: null,
            lastError: null,

            ...(discoveryComplete
              ? {
                  status: "PROCESSING",
                  discoveryCompletedAt:
                    new Date(),
                }
              : {}),
          },
        });

      return {
        batch: updated,
        inserted: insertedCount,

        duplicates:
          messageIds.length -
          insertedCount,

        discoveryComplete,
      };
    },
  );
}

/**
 * Restart discovery while preserving every
 * previously discovered message identifier.
 *
 * Used for expired history cursors or invalid
 * Gmail pagination tokens.
 */
export async function restartSyncDiscovery(
  input: RestartDiscoveryInput,
) {
  validateBatchBoundaries(input);

  return withOwnedIntegration(
    input.lease,

    async (tx) => {
      const batch =
        await requireActiveBatch(
          tx,
          input.lease,
          input.batchId,
        );

      return tx.emailSyncBatch.update({
        where: {
          userId_id: {
            userId: input.lease.userId,
            id: batch.id,
          },
        },

        data: {
          mode: input.mode,
          status: "DISCOVERING",

          startHistoryId:
            input.startHistoryId ?? null,

          endHistoryId:
            input.endHistoryId ?? null,

          windowStartAt:
            input.windowStartAt ?? null,

          windowEndAt:
            input.windowEndAt ?? null,

          nextPageToken: null,

          discoveryCompletedAt: null,

          discoveryPages: 0,

          visitedPageTokenHashes: {
            set: [],
          },

          lastErrorCode: null,
          lastError: null,
        },
      });
    },
  );
}

/**
 * Retrieve messages awaiting metadata inspection.
 */
export async function listPendingSyncQueueItems(
  input: QueueReadInput,
) {
  const limit = normalizeLimit(
    input.limit,
  );

  return withOwnedIntegration(
    input.lease,

    async (tx) => {
      const batch =
        await requireActiveBatch(
          tx,
          input.lease,
          input.batchId,
        );

      if (batch.status !== "PROCESSING") {
        throw checkpointError(
          "Message discovery must finish before metadata processing.",
        );
      }

      return tx.emailSyncQueueItem.findMany({
        where: {
          userId: input.lease.userId,
          batchId: input.batchId,
          status: "PENDING",
        },

        orderBy: [
          { attemptCount: "asc" },
          { createdAt: "asc" },
          { id: "asc" },
        ],

        take: limit,
      });
    },
  );
}

/**
 * Retrieve eligible messages chronologically.
 *
 * All pending metadata must be resolved first,
 * otherwise an undiscovered timestamp could
 * invalidate chronological processing.
 */
export async function listReadySyncQueueItems(
  input: QueueReadInput,
) {
  const limit = normalizeLimit(
    input.limit,
  );

  return withOwnedIntegration(
    input.lease,

    async (tx) => {
      const batch =
        await requireActiveBatch(
          tx,
          input.lease,
          input.batchId,
        );

      if (batch.status !== "PROCESSING") {
        throw checkpointError(
          "Synchronization discovery is incomplete.",
        );
      }

      const pending =
        await tx.emailSyncQueueItem.count({
          where: {
            userId: input.lease.userId,
            batchId: input.batchId,
            status: "PENDING",
          },
        });

      if (pending > 0) {
        return [];
      }

      return tx.emailSyncQueueItem.findMany({
        where: {
          userId: input.lease.userId,
          batchId: input.batchId,
          status: "READY",

          receivedAt: {
            not: null,
          },
        },

        orderBy: [
          { receivedAt: "asc" },
          { providerMessageId: "asc" },
        ],

        take: limit,
      });
    },
  );
}

/**
 * Record the beginning of a retrieval or
 * processing attempt.
 */
export async function recordSyncQueueAttempt(
  input: QueueItemInput,
) {
  return withOwnedIntegration(
    input.lease,

    async (tx) => {
      const item =
        await requireQueueItem(
          tx,
          input,
        );

      if (
        item.status !== "PENDING" &&
        item.status !== "READY"
      ) {
        throw checkpointError(
          "Completed queue items cannot be retried.",
        );
      }

      return tx.emailSyncQueueItem.update({
        where: {
          id: item.id,
        },

        data: {
          attemptCount: {
            increment: 1,
          },

          lastAttemptAt: new Date(),
        },
      });
    },
  );
}

/**
 * Mark a relevant Gmail message ready for
 * chronological processing.
 */
export async function markSyncQueueItemReady(
  input: MarkQueueItemReadyInput,
) {
  if (
    !Number.isFinite(
      input.receivedAt.getTime(),
    )
  ) {
    throw checkpointError(
      "Message timestamp is invalid.",
    );
  }

  return withOwnedIntegration(
    input.lease,

    async (tx) => {
      const item =
        await requireQueueItem(
          tx,
          input,
        );

      if (
        item.status === "READY" &&
        item.receivedAt?.getTime() ===
          input.receivedAt.getTime()
      ) {
        return item;
      }

      if (item.status !== "PENDING") {
        throw checkpointError(
          "Only pending messages can become ready.",
        );
      }

      return tx.emailSyncQueueItem.update({
        where: {
          id: item.id,
        },

        data: {
          status: "READY",

          receivedAt:
            input.receivedAt,

          lastErrorCode: null,
          lastError: null,
        },
      });
    },
  );
}

/**
 * Mark a queue item as processed or ignored.
 *
 * A processed message must already exist in
 * EmailMessage with a terminal processing state.
 */
export async function markSyncQueueItemTerminal(
  input: MarkQueueItemTerminalInput,
) {
  return withOwnedIntegration(
    input.lease,

    async (tx) => {
      const item =
        await requireQueueItem(
          tx,
          input,
        );

      if (item.status === input.status) {
        return item;
      }

      if (
        item.status === "PROCESSED" ||
        item.status === "IGNORED"
      ) {
        throw checkpointError(
          "A terminal queue item cannot change status.",
        );
      }

      if (input.status === "PROCESSED") {
        const message =
          await tx.emailMessage.findFirst({
            where: {
              userId: input.lease.userId,

              integrationId:
                input.lease.integrationId,

              providerMessageId:
                item.providerMessageId,

              processingStatus: {
                in: [
                  "PROCESSED",
                  "NEEDS_REVIEW",
                  "IGNORED",
                ],
              },
            },

            select: {
              id: true,
            },
          });

        if (!message) {
          throw checkpointError(
            "Cannot complete a queue item before its email is durably processed.",
          );
        }
      }

      return tx.emailSyncQueueItem.update({
        where: {
          id: item.id,
        },

        data: {
          status: input.status,
          processedAt: new Date(),

          lastErrorCode: null,
          lastError: null,
        },
      });
    },
  );
}

/**
 * Preserve failed messages for future attempts.
 *
 * Raw Google errors are intentionally not stored.
 */
export async function recordSyncQueueItemFailure(
  input: RecordQueueItemFailureInput,
) {
  return withOwnedIntegration(
    input.lease,

    async (tx) => {
      const item =
        await requireQueueItem(
          tx,
          input,
        );

      if (
        item.status !== "PENDING" &&
        item.status !== "READY"
      ) {
        throw checkpointError(
          "Cannot record a failure for a completed queue item.",
        );
      }

      return tx.emailSyncQueueItem.update({
        where: {
          id: item.id,
        },

        data: {
          lastAttemptAt: new Date(),

          lastErrorCode:
            sanitizeErrorCode(
              input.errorCode,
            ),

          lastError:
            "Message synchronization failed and will be retried.",
        },
      });
    },
  );
}

/**
 * Record a batch-level discovery failure
 * without discarding its checkpoint.
 */
export async function recordSyncBatchFailure(
  lease: GmailSyncLease,
  batchId: string,
  errorCode: string,
) {
  return withOwnedIntegration(
    lease,

    async (tx) => {
      const batch =
        await requireActiveBatch(
          tx,
          lease,
          batchId,
        );

      return tx.emailSyncBatch.update({
        where: {
          userId_id: {
            userId: lease.userId,
            id: batch.id,
          },
        },

        data: {
          lastErrorCode:
            sanitizeErrorCode(errorCode),

          lastError:
            "Synchronization was interrupted and will resume.",
        },
      });
    },
  );
}

async function readQueueProgress(
  tx: Transaction,
  userId: string,
  batchId: string,
): Promise<QueueProgress> {
  const groups =
    await tx.emailSyncQueueItem.groupBy({
      by: ["status"],

      where: {
        userId,
        batchId,
      },

      _count: {
        _all: true,
      },
    });

  const counts: Record<
    EmailSyncQueueStatus,
    number
  > = {
    PENDING: 0,
    READY: 0,
    PROCESSED: 0,
    IGNORED: 0,
  };

  for (const group of groups) {
    counts[group.status] =
      group._count._all;
  }

  return {
    pending: counts.PENDING,
    ready: counts.READY,
    processed: counts.PROCESSED,
    ignored: counts.IGNORED,

    total:
      counts.PENDING +
      counts.READY +
      counts.PROCESSED +
      counts.IGNORED,

    remaining:
      counts.PENDING +
      counts.READY,
  };
}

/**
 * Retrieve durable batch progress.
 */
export async function getSyncQueueProgress(
  lease: GmailSyncLease,
  batchId: string,
): Promise<QueueProgress> {
  return withOwnedIntegration(
    lease,

    async (tx) => {
      await requireActiveBatch(
        tx,
        lease,
        batchId,
      );

      return readQueueProgress(
        tx,
        lease.userId,
        batchId,
      );
    },
  );
}

/**
 * Validate that the batch is eligible for
 * completion.
 *
 * This intentionally does NOT update the
 * integration history cursor or close the batch.
 *
 * Final completion must occur atomically with
 * completeGmailSync in the sync repository.
 */
export async function getSyncBatchCompletion(
  lease: GmailSyncLease,
  batchId: string,
) {
  return withOwnedIntegration(
    lease,

    async (tx) => {
      const batch =
        await requireActiveBatch(
          tx,
          lease,
          batchId,
        );

      const progress =
        await readQueueProgress(
          tx,
          lease.userId,
          batchId,
        );

      const complete =
        batch.status === "PROCESSING" &&
        batch.discoveryCompletedAt !== null &&
        batch.nextPageToken === null &&
        progress.remaining === 0 &&
        isValidSyncHistoryId(
          batch.endHistoryId,
        );

      return {
        batchId: batch.id,
        mode: batch.mode,
        complete,

        endHistoryId:
          complete
            ? batch.endHistoryId
            : null,

        progress,
      };
    },
  );
}