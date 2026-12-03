import "server-only";

import type { gmail_v1 } from "googleapis";

import { GMAIL_SYNC_CONFIG } from "./gmail.constants";

import {
  GmailSyncError,
  getGmailErrorStatus,
} from "./gmail.sync.errors";

export interface GmailHistoryResult {
  messageIds: string[];
  startHistoryId: string;
  endHistoryId: string;
}

export interface GmailHistoryOptions {
  gmail: gmail_v1.Gmail;
  startHistoryId: string;
  heartbeat?: () => Promise<void>;
}

export function isValidGmailHistoryId(
  value: unknown,
): value is string {
  return (
    typeof value === "string" &&
    /^\d+$/.test(value) &&
    value !== "0"
  );
}

export async function getCurrentGmailHistoryId(
  gmail: gmail_v1.Gmail,
): Promise<string> {
  const { data } = await gmail.users.getProfile({
    userId: "me",
  });

  if (!isValidGmailHistoryId(data.historyId)) {
    throw new GmailSyncError(
      "INVALID_HISTORY_CURSOR",
      "Gmail returned an invalid history cursor.",
      true,
    );
  }

  return data.historyId;
}

export async function listGmailHistoryMessages({
  gmail,
  startHistoryId,
  heartbeat,
}: GmailHistoryOptions): Promise<GmailHistoryResult> {
  if (!isValidGmailHistoryId(startHistoryId)) {
    throw new GmailSyncError(
      "INVALID_HISTORY_CURSOR",
      "The stored Gmail history cursor is invalid.",
    );
  }

  const messageIds = new Set<string>();
  const visitedPageTokens = new Set<string>();

  let pageToken: string | undefined;
  let endHistoryId: string | undefined;

  do {
    await heartbeat?.();

    if (pageToken) {
      if (visitedPageTokens.has(pageToken)) {
        throw new GmailSyncError(
          "GMAIL_REQUEST_FAILED",
          "Gmail returned a repeated history page.",
          true,
        );
      }

      visitedPageTokens.add(pageToken);
    }

    try {
      const { data } = await gmail.users.history.list({
        userId: "me",
        startHistoryId,
        historyTypes: ["messageAdded"],
        maxResults: GMAIL_SYNC_CONFIG.historyPageSize,
        pageToken,
      });

      for (const history of data.history ?? []) {
        for (
          const addition of history.messagesAdded ?? []
        ) {
          const messageId = addition.message?.id;

          if (messageId) {
            messageIds.add(messageId);
          }
        }
      }

      pageToken = data.nextPageToken ?? undefined;

      if (!pageToken) {
        endHistoryId = data.historyId ?? undefined;
      }
    } catch (error) {
      if (getGmailErrorStatus(error) === 404) {
        throw new GmailSyncError(
          "HISTORY_EXPIRED",
          "The Gmail history cursor has expired.",
        );
      }

      throw error;
    }
  } while (pageToken);

  if (
    !isValidGmailHistoryId(endHistoryId) ||
    BigInt(endHistoryId) < BigInt(startHistoryId)
  ) {
    throw new GmailSyncError(
      "INVALID_HISTORY_CURSOR",
      "Gmail returned an invalid ending history cursor.",
      true,
    );
  }

  return {
    messageIds: [...messageIds],
    startHistoryId,
    endHistoryId,
  };
}