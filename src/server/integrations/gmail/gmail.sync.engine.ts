import "server-only";

import { prisma } from "@/server/db/client";

import { getAuthorizedGmailClient } from "./gmail.auth";

import { GMAIL_SYNC_CONFIG } from "./gmail.constants";

import { discoverGmailMessages } from "./gmail.discovery";

import {
  getGmailMessageMetadata,
  isPotentialJobEmail,
  isExcludedGmailMessage,
} from "./gmail.message-filter";

import { parseGmailMessage } from "./gmail.parser";

import {
  acquireGmailSyncLease,
  renewGmailSyncLease,
  assertGmailSyncLease,
  completeGmailSync,
  failGmailSync,
} from "./gmail.sync.repository";

import {
  GmailSyncError,
  getGmailErrorStatus,
  normalizeGmailSyncError,
} from "./gmail.sync.errors";

import {
  createEmptySyncSummary,
} from "./gmail.sync.types";

import type {
  GmailSyncOptions,
  GmailSyncResult,
} from "./gmail.sync.types";

import type { ParsedGmailMessage } from "./gmail.types";

import {
  processEmail,
} from "@/server/email/processing/email.processor";

type MessageFetchResult =
  | {
      type: "MESSAGE";
      message: ParsedGmailMessage;
    }
  | {
      type: "IGNORED";
    };

const DATABASE_BATCH_SIZE = 500;

export async function runGmailSync(
  userId: string,
  integrationId: string,
  options: GmailSyncOptions = {},
): Promise<GmailSyncResult> {
  const trigger = options.trigger ?? "MANUAL";

  const lease = await acquireGmailSyncLease({
    userId,
    integrationId,
    trigger,
    forceFull: options.forceFull,
  });

  const summary = createEmptySyncSummary(
    GMAIL_SYNC_CONFIG.initialLookbackDays,
  );

  let lastRenewalAt = Date.now();

  async function heartbeat() {
    if (
      Date.now() - lastRenewalAt >=
      GMAIL_SYNC_CONFIG.leaseRenewalIntervalMs
    ) {
      await renewGmailSyncLease(lease);

      lastRenewalAt = Date.now();
    } else {
      await assertGmailSyncLease(lease);
    }
  }

  try {
    const { gmail, integration } =
      await getAuthorizedGmailClient(
        userId,
        integrationId,
        lease,
      );

    const discovery =
      await discoverGmailMessages({
        gmail,
        historyId: integration.historyId,
        lastSyncedAt: integration.lastSyncedAt,
        forceFull: options.forceFull,
        heartbeat,
      });

    const uniqueIds = [
      ...new Set(discovery.messageIds),
    ];

    summary.matchedMessages = uniqueIds.length;

    const existingIds = new Set<string>();

    for (
      let index = 0;
      index < uniqueIds.length;
      index += DATABASE_BATCH_SIZE
    ) {
      await heartbeat();

      const batch = uniqueIds.slice(
        index,
        index + DATABASE_BATCH_SIZE,
      );

      const existingMessages =
        await prisma.emailMessage.findMany({
          where: {
            userId,
            integrationId,

            providerMessageId: {
              in: batch,
            },
          },

          select: {
            providerMessageId: true,
          },
        });

      for (const message of existingMessages) {
        existingIds.add(
          message.providerMessageId,
        );
      }
    }

    const pendingIds = uniqueIds.filter(
      (id) => !existingIds.has(id),
    );

    summary.duplicates =
      uniqueIds.length - pendingIds.length;

    const messages: ParsedGmailMessage[] = [];

    const concurrency =
      GMAIL_SYNC_CONFIG.concurrency;

    for (
      let index = 0;
      index < pendingIds.length;
      index += concurrency
    ) {
      await heartbeat();

      const batch = pendingIds.slice(
        index,
        index + concurrency,
      );

      const results = await Promise.allSettled(
        batch.map(
          async (
            id,
          ): Promise<MessageFetchResult> => {
            try {
              if (
                discovery.mode === "INCREMENTAL"
              ) {
                const metadata =
                  await getGmailMessageMetadata(
                    gmail,
                    id,
                  );

                if (
                  !isPotentialJobEmail(metadata)
                ) {
                  return {
                    type: "IGNORED",
                  };
                }
              }

              const { data } =
                await gmail.users.messages.get({
                  userId: "me",
                  id,
                  format: "full",
                });

              if (
                isExcludedGmailMessage(data)
              ) {
                return {
                  type: "IGNORED",
                };
              }

              return {
                type: "MESSAGE",
                message: parseGmailMessage(data),
              };
            } catch (error) {
              if (
                getGmailErrorStatus(error) === 404
              ) {
                return {
                  type: "IGNORED",
                };
              }

              throw error;
            }
          },
        ),
      );

      for (const result of results) {
        if (result.status === "rejected") {
          const error =
            normalizeGmailSyncError(
              result.reason,
            );

          if (
            error.code ===
              "AUTHORIZATION_FAILED" ||
            error.code ===
              "GMAIL_RATE_LIMITED"
          ) {
            throw error;
          }

          summary.failed++;

          continue;
        }

        if (
          result.value.type === "IGNORED"
        ) {
          summary.ignored++;

          continue;
        }

        messages.push(
          result.value.message,
        );
      }
    }

    if (summary.failed > 0) {
      return await completeGmailSync({
        lease,
        summary,
        mode: discovery.mode,

        errorCode:
          "GMAIL_REQUEST_FAILED",

        errorMessage:
          "One or more messages could not be retrieved. Synchronization will retry.",
      });
    }

    messages.sort(
      (a, b) =>
        a.receivedAt.getTime() -
          b.receivedAt.getTime() ||
        a.id.localeCompare(b.id),
    );

    const processingLimit =
      GMAIL_SYNC_CONFIG.maxMessagesPerSync;

    const processingBatch =
      messages.slice(0, processingLimit);

    summary.hasMore =
      messages.length > processingLimit;

    for (const message of processingBatch) {
      await heartbeat();

      try {
        const result = await processEmail({
          userId,
          integrationId,
          message,
          lease,
        });

        switch (result) {
          case "CREATED":
            summary.createdApplications++;
            break;

          case "MATCHED":
            summary.matchedApplications++;
            break;

          case "REVIEW":
            summary.needsReview++;
            break;

          case "IGNORED":
            summary.ignored++;
            break;

          case "DUPLICATE":
            summary.duplicates++;
            break;
        }
      } catch (error) {
        if (
          error instanceof GmailSyncError &&
          (
            error.code === "LEASE_LOST" ||
            error.code === "SYNC_IN_PROGRESS" ||
            error.code === "INTEGRATION_INACTIVE" ||
            error.code === "INTEGRATION_NOT_FOUND"
          )
        ) {
          throw error;
        }

        summary.failed++;

        console.error(
          "Email processing failed:",
          error instanceof Error
            ? error.name
            : "Unknown error",
        );

        break;
      }
    }

    await heartbeat();

    return await completeGmailSync({
      lease,
      summary,
      mode: discovery.mode,

      endHistoryId:
        summary.failed === 0 &&
        !summary.hasMore
          ? discovery.endHistoryId
          : undefined,
    });
  } catch (error) {
    const normalized =
      normalizeGmailSyncError(error);

    try {
      await failGmailSync({
        lease,
        errorCode: normalized.code,
        errorMessage: normalized.message,
      });
    } catch (finalizationError) {
      console.error(
        "Unable to finalize Gmail sync:",
        finalizationError instanceof Error
          ? finalizationError.name
          : "Unknown error",
      );
    }

    throw normalized;
  }
}