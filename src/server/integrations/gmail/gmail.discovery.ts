import "server-only";

import type { gmail_v1 } from "googleapis";

import type {
  EmailSyncMode,
} from "@/generated/prisma/client";

import { GMAIL_SYNC_CONFIG } from "./gmail.constants";

import { GmailSyncError } from "./gmail.sync.errors";

import {
  getCurrentGmailHistoryId,
  listGmailHistoryMessages,
} from "./gmail.history";

export interface GmailDiscoveryOptions {
  gmail: gmail_v1.Gmail;
  historyId: string | null;
  lastSyncedAt: Date | null;
  forceFull?: boolean;
  heartbeat?: () => Promise<void>;
}

export interface GmailDiscoveryResult {
  mode: EmailSyncMode;
  messageIds: string[];
  startHistoryId: string | null;
  endHistoryId: string;
  windowStartAt: Date | null;
  windowEndAt: Date | null;
}

interface FullDiscoveryOptions {
  gmail: gmail_v1.Gmail;
  mode: "FULL" | "RECOVERY";
  windowStartAt: Date;
  windowEndAt: Date;
  heartbeat?: () => Promise<void>;
}

const DAY_MS = 24 * 60 * 60 * 1000;

const MINUTE_MS = 60 * 1000;

const SUBJECT_QUERIES = [
  'subject:"application"',
  'subject:"thank you for applying"',
  'subject:"thanks for applying"',
  'subject:"interview"',
  'subject:"next steps"',
  'subject:"recruiter"',
  'subject:"assessment"',
  'subject:"candidacy"',
  'subject:"job offer"',
];

export function buildGmailDiscoveryQuery(
  windowStartAt: Date,
  windowEndAt: Date,
): string {
  const start = Math.floor(
    windowStartAt.getTime() / 1000,
  );

  const end = Math.ceil(
    windowEndAt.getTime() / 1000,
  ) + 1;

  return [
    `after:${start}`,
    `before:${end}`,
    "-in:spam",
    "-in:trash",
    "-in:sent",
    "{",
    ...SUBJECT_QUERIES,
    "}",
  ].join(" ");
}

export function getInitialSyncWindow(
  now = new Date(),
): Date {
  return new Date(
    now.getTime() -
      GMAIL_SYNC_CONFIG.initialLookbackDays *
        DAY_MS,
  );
}

export function getRecoverySyncWindow(
  lastSyncedAt: Date | null,
  now = new Date(),
): Date {
  const initialWindow = getInitialSyncWindow(now);

  if (!lastSyncedAt) {
    return initialWindow;
  }

  const recoveryWindow = new Date(
    Math.min(
      lastSyncedAt.getTime(),
      now.getTime(),
    ) -
      GMAIL_SYNC_CONFIG.recoveryOverlapMinutes *
        MINUTE_MS,
  );

  return new Date(
    Math.min(
      initialWindow.getTime(),
      recoveryWindow.getTime(),
    ),
  );
}

async function discoverFullGmailMessages({
  gmail,
  mode,
  windowStartAt,
  windowEndAt,
  heartbeat,
}: FullDiscoveryOptions): Promise<GmailDiscoveryResult> {
  await heartbeat?.();

  // Capture the history anchor before scanning.
  // Messages arriving during discovery will be
  // picked up by the subsequent incremental sync.
  const anchorHistoryId =
    await getCurrentGmailHistoryId(gmail);

  // The upper boundary must not precede the
  // history anchor capture.
  const effectiveWindowEndAt = new Date(
    Math.max(
      windowEndAt.getTime(),
      Date.now(),
    ),
  );

  const query = buildGmailDiscoveryQuery(
    windowStartAt,
    effectiveWindowEndAt,
  );

  const messageIds = new Set<string>();
  const visitedPageTokens = new Set<string>();

  let pageToken: string | undefined;

  do {
    await heartbeat?.();

    if (pageToken) {
      if (visitedPageTokens.has(pageToken)) {
        throw new GmailSyncError(
          "GMAIL_REQUEST_FAILED",
          "Gmail returned a repeated message page.",
          true,
        );
      }

      visitedPageTokens.add(pageToken);
    }

    const { data } =
      await gmail.users.messages.list({
        userId: "me",
        q: query,
        maxResults:
          GMAIL_SYNC_CONFIG.pageSize,
        pageToken,
      });

    for (const message of data.messages ?? []) {
      if (message.id) {
        messageIds.add(message.id);
      }
    }

    pageToken = data.nextPageToken ?? undefined;
  } while (pageToken);

  return {
    mode,
    messageIds: [...messageIds],
    startHistoryId: null,
    endHistoryId: anchorHistoryId,
    windowStartAt,
    windowEndAt: effectiveWindowEndAt,
  };
}

export async function discoverGmailMessages({
  gmail,
  historyId,
  lastSyncedAt,
  forceFull = false,
  heartbeat,
}: GmailDiscoveryOptions): Promise<GmailDiscoveryResult> {
  const now = new Date();

  if (historyId && !forceFull) {
    try {
      const result =
        await listGmailHistoryMessages({
          gmail,
          startHistoryId: historyId,
          heartbeat,
        });

      return {
        mode: "INCREMENTAL",
        messageIds: result.messageIds,
        startHistoryId:
          result.startHistoryId,
        endHistoryId:
          result.endHistoryId,
        windowStartAt: null,
        windowEndAt: null,
      };
    } catch (error) {
      if (
        !(error instanceof GmailSyncError) ||
        (
          error.code !== "HISTORY_EXPIRED" &&
          error.code !== "INVALID_HISTORY_CURSOR"
        )
      ) {
        throw error;
      }

      return discoverFullGmailMessages({
        gmail,
        mode: "RECOVERY",
        windowStartAt:
          getRecoverySyncWindow(
            lastSyncedAt,
            now,
          ),
        windowEndAt: now,
        heartbeat,
      });
    }
  }

  return discoverFullGmailMessages({
    gmail,
    mode: "FULL",
    windowStartAt: lastSyncedAt
      ? getRecoverySyncWindow(lastSyncedAt, now)
      : getInitialSyncWindow(now),
    windowEndAt: now,
    heartbeat,
  });
}