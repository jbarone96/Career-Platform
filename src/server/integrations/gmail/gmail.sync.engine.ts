import "server-only";

import { prisma } from "@/server/db/client";

import { getAuthorizedGmailClient } from "./gmail.auth";
import { GMAIL_SYNC_CONFIG } from "./gmail.constants";
import { parseGmailMessage } from "./gmail.parser";

import {
  processEmail,
} from "@/server/email/processing/email.processor";

import {
  acquireGmailSyncLease,
  assertGmailSyncLease,
  renewGmailSyncLease,
  completeGmailSync,
  failGmailSync,
} from "./gmail.sync.repository";

import {
  listPendingSyncQueueItems,
  listReadySyncQueueItems,
  recordSyncQueueAttempt,
  markSyncQueueItemReady,
  markSyncQueueItemTerminal,
  recordSyncQueueItemFailure,
  getSyncBatchCompletion,
} from "./gmail.queue.repository";

import {
  discoverDurableGmailBatch,
} from "./gmail.durable-discovery";

import {
  inspectDurableGmailMessage,
  retrieveDurableGmailMessage,
} from "./gmail.durable-messages";

import {
  createGmailExecutionBudget,
  GMAIL_EXECUTION_CONFIG,
} from "./gmail.execution";

import {
  GmailSyncError,
  normalizeGmailSyncError,
} from "./gmail.sync.errors";

import {
  createEmptySyncSummary,
  type GmailSyncOptions,
  type GmailSyncResult,
} from "./gmail.sync.types";

function isFatalSyncError(
  error: GmailSyncError,
): boolean {
  return [
    "LEASE_LOST",
    "SYNC_IN_PROGRESS",
    "INTEGRATION_NOT_FOUND",
    "INTEGRATION_INACTIVE",
    "AUTO_SYNC_DISABLED",
    "AUTHORIZATION_FAILED",
    "GMAIL_RATE_LIMITED",
  ].includes(error.code);
}

export async function runGmailSync(
  userId: string,
  integrationId: string,
  options: GmailSyncOptions = {},
): Promise<GmailSyncResult> {
  const budget =
    createGmailExecutionBudget();

  const lease =
    await acquireGmailSyncLease({
      userId,
      integrationId,

      trigger:
        options.trigger ?? "MANUAL",

      forceFull:
        options.forceFull ?? false,
    });

  const summary =
    createEmptySyncSummary(
      GMAIL_SYNC_CONFIG.initialLookbackDays,
    );

  let lastRenewedAt =
    Date.now();

  async function heartbeat() {
    const now = Date.now();

    if (
      now - lastRenewedAt >=
      GMAIL_SYNC_CONFIG.leaseRenewalIntervalMs
    ) {
      await renewGmailSyncLease(
        lease,
      );

      lastRenewedAt =
        Date.now();

      return;
    }

    await assertGmailSyncLease(
      lease,
    );
  }

  try {
    const { gmail, integration } =
      await getAuthorizedGmailClient(
        userId,
        integrationId,
        lease,
      );

    const discovery =
      await discoverDurableGmailBatch({
        gmail,
        lease,

        historyId:
          integration.historyId,

        lastSyncedAt:
          integration.lastSyncedAt,

        forceFull:
          options.forceFull,

        budget,
        heartbeat,
      });

    const batch =
      discovery.batch;

    summary.matchedMessages =
      discovery.messagesDiscovered;

    // No batch was created because the
    // execution budget was already exhausted.
    if (!batch) {
      summary.hasMore = true;

      return await completeGmailSync({
        lease,
        summary,
        mode: lease.mode,
      });
    }

    // Discovery must finish before we inspect
    // metadata or process application events.
    if (!discovery.discoveryComplete) {
      summary.hasMore = true;

      return await completeGmailSync({
        lease,
        summary,
        mode: batch.mode,
        batchId: batch.id,
      });
    }

    const pending =
      await listPendingSyncQueueItems({
        lease,
        batchId: batch.id,

        limit:
          GMAIL_EXECUTION_CONFIG.maxMetadataMessagesPerRun,
      });

    // Avoid retrieving messages that have
    // already been durably processed.
    const existingMessages =
      pending.length > 0
        ? await prisma.emailMessage.findMany({
            where: {
              userId,
              integrationId,

              providerMessageId: {
                in: pending.map(
                  (item) =>
                    item.providerMessageId,
                ),
              },

              processingStatus: {
                in: [
                  "PROCESSED",
                  "NEEDS_REVIEW",
                  "IGNORED",
                ],
              },
            },

            select: {
              providerMessageId: true,
            },
          })
        : [];

    const existingIds = new Set(
      existingMessages.map(
        (message) =>
          message.providerMessageId,
      ),
    );

    const concurrency =
      GMAIL_EXECUTION_CONFIG.concurrency;

    // Metadata requests may run concurrently.
    // Queue mutations remain lease-protected.
    for (
      let index = 0;
      index < pending.length;
      index += concurrency
    ) {
      if (!budget.canStartRequest()) {
        break;
      }

      await heartbeat();

      const items =
        pending.slice(
          index,
          index + concurrency,
        );

      const requests: typeof pending = [];

      for (const item of items) {
        if (!budget.canStartRequest()) {
          break;
        }

        const queueInput = {
          lease,
          batchId: batch.id,
          itemId: item.id,
        };

        if (
          existingIds.has(
            item.providerMessageId,
          )
        ) {
          await markSyncQueueItemTerminal({
            ...queueInput,
            status: "PROCESSED",
          });

          summary.duplicates++;

          continue;
        }

        await recordSyncQueueAttempt(
          queueInput,
        );

        requests.push(item);
      }

      if (!budget.canStartRequest()) {
        break;
      }

      const results =
        await Promise.allSettled(
          requests.map((item) =>
            inspectDurableGmailMessage({
              gmail,

              messageId:
                item.providerMessageId,

              budget,
            }),
          ),
        );

      // Persist metadata outcomes sequentially
      // to avoid unnecessary row-lock contention.
      for (
        let resultIndex = 0;
        resultIndex < results.length;
        resultIndex++
      ) {
        const result =
          results[resultIndex];

        const item =
          requests[resultIndex];

        const queueInput = {
          lease,
          batchId: batch.id,
          itemId: item.id,
        };

        if (result.status === "rejected") {
          const error =
            normalizeGmailSyncError(
              result.reason,
            );

          if (isFatalSyncError(error)) {
            throw error;
          }

          await recordSyncQueueItemFailure({
            ...queueInput,
            errorCode: error.code,
          });

          summary.failed++;

          continue;
        }

        if (
          result.value.type === "IGNORED"
        ) {
          await markSyncQueueItemTerminal({
            ...queueInput,
            status: "IGNORED",
          });

          summary.ignored++;

          continue;
        }

        await markSyncQueueItemReady({
          ...queueInput,

          receivedAt:
            result.value.receivedAt,
        });
      }

      // Retry failed metadata in a later
      // execution instead of hammering Gmail.
      if (summary.failed > 0) {
        break;
      }
    }

    // This repository method returns no ready
    // items until every pending metadata record
    // has been resolved.
    const ready =
      summary.failed === 0 &&
      budget.canStartRequest()
        ? await listReadySyncQueueItems({
            lease,
            batchId: batch.id,

            limit:
              GMAIL_EXECUTION_CONFIG.maxProcessedMessagesPerRun,
          })
        : [];

    // Application events must be processed
    // sequentially in chronological order.
    for (const item of ready) {
      if (!budget.canStartRequest()) {
        break;
      }

      await heartbeat();

      const queueInput = {
        lease,
        batchId: batch.id,
        itemId: item.id,
      };

      try {
        await recordSyncQueueAttempt(
          queueInput,
        );

        // A previous execution may have
        // committed the email before crashing
        // while updating the queue.
        const existing =
          await prisma.emailMessage.findFirst({
            where: {
              userId,
              integrationId,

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

        if (existing) {
          await markSyncQueueItemTerminal({
            ...queueInput,
            status: "PROCESSED",
          });

          summary.duplicates++;

          continue;
        }

        if (!budget.canStartRequest()) {
          break;
        }

        const retrieved =
          await retrieveDurableGmailMessage({
            gmail,

            messageId:
              item.providerMessageId,

            budget,
          });

        if (
          retrieved.type === "IGNORED"
        ) {
          await markSyncQueueItemTerminal({
            ...queueInput,
            status: "IGNORED",
          });

          summary.ignored++;

          continue;
        }

        const message =
          parseGmailMessage(
            retrieved.message,
          );

        // The timestamp used by the processor
        // must match our durable ordering.
        if (
          !item.receivedAt ||
          message.receivedAt.getTime() !==
            item.receivedAt.getTime()
        ) {
          throw new GmailSyncError(
            "MESSAGE_PROCESSING_FAILED",
            "Message timestamp differs from its synchronization checkpoint.",
            true,
          );
        }

        if (!budget.canContinue()) {
          break;
        }

        await heartbeat();

        const result =
          await processEmail({
            userId,
            integrationId,
            message,
            lease,
          });

        // Verify the email is durably committed
        // before marking its queue item complete.
        await markSyncQueueItemTerminal({
          ...queueInput,
          status: "PROCESSED",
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
        const normalized =
          normalizeGmailSyncError(
            error,
          );

        if (
          isFatalSyncError(
            normalized,
          )
        ) {
          throw normalized;
        }

        await recordSyncQueueItemFailure({
          ...queueInput,

          errorCode:
            normalized.code,
        });

        summary.failed++;

        // Do not process newer messages
        // ahead of a failed older message.
        break;
      }
    }

    await heartbeat();

    const completion =
      await getSyncBatchCompletion(
        lease,
        batch.id,
      );

    summary.hasMore =
      !completion.complete;

    return await completeGmailSync({
      lease,
      summary,

      mode: completion.mode,

      batchId:
        completion.batchId,

      endHistoryId:
        completion.complete &&
        summary.failed === 0
          ? completion.endHistoryId
          : undefined,

      ...(summary.failed > 0
        ? {
            errorCode:
              "MESSAGE_PROCESSING_FAILED",

            errorMessage:
              "One or more messages could not be processed. Synchronization will retry.",
          }
        : {}),
    });
  } catch (error) {
    const normalized =
      normalizeGmailSyncError(
        error,
      );

    try {
      await failGmailSync({
        lease,

        errorCode:
          normalized.code,

        errorMessage:
          normalized.message,
      });
    } catch (finalizationError) {
      console.error(
        "Gmail synchronization finalization failed:",
        finalizationError instanceof Error
          ? finalizationError.name
          : "Unknown error",
      );
    }

    throw normalized;
  }
}