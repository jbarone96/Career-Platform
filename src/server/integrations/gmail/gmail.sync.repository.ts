import "server-only";

import { randomUUID } from "node:crypto";

import { prisma } from "@/server/db/client";

import type {
  Prisma,
  EmailSyncMode,
  EmailSyncRunStatus,
} from "@/generated/prisma/client";

import { GMAIL_SYNC_CONFIG } from "./gmail.constants";

import {
  GmailSyncError,
  isValidSyncHistoryId,
} from "./gmail.sync.errors";

import type {
  AcquireGmailSyncLeaseInput,
  CompleteGmailSyncInput,
  FailGmailSyncInput,
  GmailSyncLease,
  GmailSyncResult,
} from "./gmail.sync.types";

const ACTIVE_BATCH_KEY = "ACTIVE";

const TRANSACTION_OPTIONS = {
  maxWait: 5000,
  timeout: 15000,
};

type Transaction = Prisma.TransactionClient;

interface CompleteDurableGmailSyncInput
  extends CompleteGmailSyncInput {
  batchId?: string;
}

function addMinutes(
  date: Date,
  minutes: number,
): Date {
  return new Date(
    date.getTime() + minutes * 60 * 1000,
  );
}

function calculateRetryDelay(
  failures: number,
): number {
  return Math.min(
    GMAIL_SYNC_CONFIG.initialRetryMinutes *
      2 ** Math.min(
        Math.max(failures - 1, 0),
        16,
      ),
    GMAIL_SYNC_CONFIG.maxRetryMinutes,
  );
}

function activeLeaseWhere(
  lease: GmailSyncLease,
  now = new Date(),
) {
  return {
    id: lease.integrationId,
    userId: lease.userId,
    provider: "GMAIL" as const,
    status: "ACTIVE" as const,

    syncLeaseId: lease.leaseId,

    syncLeaseExpiresAt: {
      gt: now,
    },
  };
}

function ownedLeaseWhere(
  lease: GmailSyncLease,
  now = new Date(),
) {
  return {
    ...activeLeaseWhere(lease, now),

    ...(lease.trigger !== "MANUAL"
      ? { autoSyncEnabled: true }
      : {}),
  };
}

function leaseLost(
  message = "The synchronization lease is no longer valid.",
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

async function lockIntegration(
  tx: Transaction,
  userId: string,
  integrationId: string,
) {
  await tx.$queryRaw`
    SELECT "id"
    FROM "email_integrations"
    WHERE "id" = ${integrationId}
      AND "userId" = ${userId}
    FOR UPDATE
  `;
}

async function findActiveBatch(
  tx: Transaction,
  userId: string,
  integrationId: string,
) {
  return tx.emailSyncBatch.findFirst({
    where: {
      userId,
      integrationId,

      activeKey: ACTIVE_BATCH_KEY,

      status: {
        in: [
          "DISCOVERING",
          "PROCESSING",
        ],
      },
    },
  });
}

/**
 * Validate durable batch completion inside
 * the same transaction that advances the
 * integration's Gmail history cursor.
 *
 * The integration row must already be locked.
 */
async function validateBatchCompletion(
  tx: Transaction,
  input: CompleteDurableGmailSyncInput,
  successful: boolean,
) {
  const {
    lease,
    batchId,
    mode,
    endHistoryId,
  } = input;

  const batch = await findActiveBatch(
    tx,
    lease.userId,
    lease.integrationId,
  );

  if (!batch) {
    if (batchId) {
      throw checkpointError(
        "The synchronization batch is no longer active.",
      );
    }

    // Backward compatibility for the existing
    // synchronization engine and integration tests.
    return null;
  }

  if (!batchId || batch.id !== batchId) {
    throw checkpointError(
      "Synchronization must finalize its active durable batch.",
    );
  }

  if (batch.mode !== mode) {
    throw checkpointError(
      "Synchronization mode does not match the active batch.",
    );
  }

  // Partial executions preserve the entire batch
  // and do not advance the integration cursor.
  if (!successful) {
    return batch;
  }

  if (
    batch.status !== "PROCESSING" ||
    batch.discoveryCompletedAt === null ||
    batch.nextPageToken !== null
  ) {
    throw checkpointError(
      "Synchronization discovery is incomplete.",
    );
  }

  if (
    !isValidSyncHistoryId(
      batch.endHistoryId,
    )
  ) {
    throw cursorError(
      "The synchronization batch has no valid ending cursor.",
    );
  }

  if (
    endHistoryId !== batch.endHistoryId
  ) {
    throw cursorError(
      "The ending cursor does not match the durable synchronization batch.",
    );
  }

  const unfinished =
    await tx.emailSyncQueueItem.count({
      where: {
        userId: lease.userId,
        batchId: batch.id,

        status: {
          in: [
            "PENDING",
            "READY",
          ],
        },
      },
    });

  if (unfinished > 0) {
    throw checkpointError(
      "Synchronization cannot complete while queue items remain unfinished.",
    );
  }

  return batch;
}

export async function acquireGmailSyncLease({
  userId,
  integrationId,
  trigger,
  forceFull = false,
}: AcquireGmailSyncLeaseInput): Promise<GmailSyncLease> {
  return prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`
        SELECT pg_advisory_xact_lock(
          hashtext(${`gmail-sync:${integrationId}`})
        )::text
      `;

      await lockIntegration(
        tx,
        userId,
        integrationId,
      );

      const now = new Date();

      const integration =
        await tx.emailIntegration.findFirst({
          where: {
            id: integrationId,
            userId,
            provider: "GMAIL",
          },
        });

      if (!integration) {
        throw new GmailSyncError(
          "INTEGRATION_NOT_FOUND",
          "Gmail integration was not found.",
        );
      }

      if (integration.status !== "ACTIVE") {
        throw new GmailSyncError(
          "INTEGRATION_INACTIVE",
          "Gmail integration is not active.",
        );
      }

      const automatic =
        trigger !== "MANUAL";

      if (
        automatic &&
        !integration.autoSyncEnabled
      ) {
        throw new GmailSyncError(
          "AUTO_SYNC_DISABLED",
          "Automatic synchronization is disabled.",
        );
      }

      const hasActiveLease = Boolean(
        integration.syncLeaseId &&
          integration.syncLeaseExpiresAt &&
          integration.syncLeaseExpiresAt > now,
      );

      if (hasActiveLease) {
        throw new GmailSyncError(
          "SYNC_IN_PROGRESS",
          "Gmail synchronization is already running.",
        );
      }

      if (
        automatic &&
        integration.nextSyncAt &&
        integration.nextSyncAt > now
      ) {
        throw new GmailSyncError(
          "SYNC_NOT_DUE",
          "Gmail synchronization is not due yet.",
        );
      }

      const activeBatch =
        await findActiveBatch(
          tx,
          userId,
          integrationId,
        );

      const leaseId = randomUUID();

      const expiresAt = new Date(
        now.getTime() +
          GMAIL_SYNC_CONFIG.leaseDurationMs,
      );

      // Existing durable work takes precedence
      // over requests to start a new full sync.
      const mode: EmailSyncMode =
        activeBatch?.mode ??
        (
          forceFull
            ? "FULL"
            : isValidSyncHistoryId(
                integration.historyId,
              )
              ? "INCREMENTAL"
              : integration.historyId
                ? "RECOVERY"
                : "FULL"
        );

      const acquired =
        await tx.emailIntegration.updateMany({
          where: {
            id: integrationId,
            userId,
            provider: "GMAIL",
            status: "ACTIVE",

            ...(automatic
              ? { autoSyncEnabled: true }
              : {}),

            AND: [
              {
                OR: [
                  { syncLeaseId: null },
                  { syncLeaseExpiresAt: null },
                  {
                    syncLeaseExpiresAt: {
                      lte: now,
                    },
                  },
                ],
              },

              ...(automatic
                ? [
                    {
                      OR: [
                        { nextSyncAt: null },
                        {
                          nextSyncAt: {
                            lte: now,
                          },
                        },
                      ],
                    },
                  ]
                : []),
            ],
          },

          data: {
            syncLeaseId: leaseId,
            syncLeaseExpiresAt: expiresAt,
            lastSyncAttemptAt: now,
          },
        });

      if (acquired.count !== 1) {
        throw new GmailSyncError(
          "SYNC_IN_PROGRESS",
          "Unable to acquire synchronization lease.",
        );
      }

      // Close abandoned synchronization runs.
      // Their durable batches remain resumable.
      await tx.emailSyncRun.updateMany({
        where: {
          userId,
          integrationId,
          status: "RUNNING",
        },

        data: {
          status: "FAILED",
          completedAt: now,
          errorCode: "LEASE_EXPIRED",
          errorMessage:
            "The previous synchronization lease expired.",
        },
      });

      const run = await tx.emailSyncRun.create({
        data: {
          userId,
          integrationId,
          trigger,
          mode,
          status: "RUNNING",
          leaseId,
          startedAt: now,

          startHistoryId:
            activeBatch
              ? activeBatch.startHistoryId
              : integration.historyId,
        },
      });

      return {
        userId,
        integrationId,
        leaseId,
        runId: run.id,
        mode,
        trigger,
        startedAt: now,
        expiresAt,
      };
    },

    TRANSACTION_OPTIONS,
  );
}

export async function renewGmailSyncLease(
  lease: GmailSyncLease,
): Promise<Date> {
  return prisma.$transaction(
    async (tx) => {
      await lockIntegration(
        tx,
        lease.userId,
        lease.integrationId,
      );

      const now = new Date();

      const expiresAt = new Date(
        now.getTime() +
          GMAIL_SYNC_CONFIG.leaseDurationMs,
      );

      const result =
        await tx.emailIntegration.updateMany({
          where: ownedLeaseWhere(
            lease,
            now,
          ),

          data: {
            syncLeaseExpiresAt: expiresAt,
          },
        });

      if (result.count !== 1) {
        throw leaseLost();
      }

      return expiresAt;
    },

    TRANSACTION_OPTIONS,
  );
}

export async function assertGmailSyncLease(
  lease: GmailSyncLease,
): Promise<void> {
  const integration =
    await prisma.emailIntegration.findFirst({
      where: ownedLeaseWhere(lease),

      select: {
        id: true,
      },
    });

  if (!integration) {
    throw leaseLost();
  }
}

export async function completeGmailSync(
  input: CompleteDurableGmailSyncInput,
): Promise<GmailSyncResult> {
  const {
    lease,
    summary,
    mode,
    endHistoryId,
    errorCode,
    errorMessage,
  } = input;

  const successful =
    summary.failed === 0 &&
    !summary.hasMore;

  const status: EmailSyncRunStatus =
    successful
      ? "COMPLETED"
      : "PARTIAL";

  return prisma.$transaction(
    async (tx) => {
      await lockIntegration(
        tx,
        lease.userId,
        lease.integrationId,
      );

      const completedAt = new Date();

      const durationMs = Math.max(
        0,
        completedAt.getTime() -
          lease.startedAt.getTime(),
      );

      const integration =
        await tx.emailIntegration.findFirst({
          where: ownedLeaseWhere(
            lease,
            completedAt,
          ),

          select: {
            historyId: true,
            consecutiveSyncFailures: true,
          },
        });

      if (!integration) {
        throw leaseLost(
          "Cannot finalize an expired synchronization.",
        );
      }

      // Validate the durable batch while the
      // integration row remains locked.
      const batch =
        await validateBatchCompletion(
          tx,
          input,
          successful,
        );

      if (successful) {
        if (
          !isValidSyncHistoryId(
            endHistoryId,
          )
        ) {
          throw cursorError(
            "Synchronization cannot complete without a valid history cursor.",
          );
        }

        if (
          isValidSyncHistoryId(
            integration.historyId,
          ) &&
          BigInt(endHistoryId) <
            BigInt(integration.historyId)
        ) {
          throw cursorError(
            "Synchronization cannot move the history cursor backwards.",
          );
        }
      }

      const consecutiveSyncFailures =
        summary.failed > 0
          ? integration.consecutiveSyncFailures + 1
          : 0;

      const retryMinutes =
        summary.failed > 0
          ? calculateRetryDelay(
              consecutiveSyncFailures,
            )
          : summary.hasMore
            ? GMAIL_SYNC_CONFIG.partialSyncRetryMinutes
            : GMAIL_SYNC_CONFIG.syncIntervalMinutes;

      const nextSyncAt = addMinutes(
        completedAt,
        retryMinutes,
      );

      const lastError =
        errorMessage ??
        (
          summary.failed > 0
            ? `${summary.failed} messages failed to process.`
            : summary.hasMore
              ? "Additional messages remain."
              : null
        );

      const finalErrorCode =
        errorCode ??
        (
          summary.failed > 0
            ? "MESSAGE_PROCESSING_FAILED"
            : null
        );

      // Complete the durable batch before
      // releasing the integration lease.
      //
      // All changes remain uncommitted until
      // the entire transaction succeeds.
      if (batch && successful) {
        const completedBatch =
          await tx.emailSyncBatch.updateMany({
            where: {
              id: batch.id,
              userId: lease.userId,

              integrationId:
                lease.integrationId,

              activeKey: ACTIVE_BATCH_KEY,
              status: "PROCESSING",

              endHistoryId:
                endHistoryId ?? null,

              nextPageToken: null,

              discoveryCompletedAt: {
                not: null,
              },
            },

            data: {
              status: "COMPLETED",

              // PostgreSQL permits multiple null
              // values in this unique constraint.
              // Clearing the key allows a new batch.
              activeKey: null,

              completedAt,

              lastErrorCode: null,
              lastError: null,
            },
          });

        if (completedBatch.count !== 1) {
          throw checkpointError(
            "The synchronization batch changed before completion.",
          );
        }
      }

      const updated =
        await tx.emailIntegration.updateMany({
          where: ownedLeaseWhere(lease),

          data: {
            syncLeaseId: null,
            syncLeaseExpiresAt: null,

            consecutiveSyncFailures,
            nextSyncAt,
            lastError,

            ...(successful
              ? {
                  lastSyncedAt: completedAt,
                  historyId: endHistoryId,

                  syncPageToken: null,
                  syncWindowStartAt: null,
                  syncWindowEndAt: null,
                  syncStartHistoryId: null,
                }
              : {}),
          },
        });

      if (updated.count !== 1) {
        throw leaseLost(
          "Synchronization ownership changed.",
        );
      }

      const run =
        await tx.emailSyncRun.updateMany({
          where: {
            id: lease.runId,
            userId: lease.userId,
            integrationId: lease.integrationId,
            leaseId: lease.leaseId,
            status: "RUNNING",
          },

          data: {
            mode,
            status,

            completedAt,
            durationMs,

            endHistoryId:
              successful
                ? endHistoryId ?? null
                : null,

            matchedMessages:
              summary.matchedMessages,

            createdApplications:
              summary.createdApplications,

            matchedApplications:
              summary.matchedApplications,

            needsReview: summary.needsReview,
            ignored: summary.ignored,
            duplicates: summary.duplicates,
            failed: summary.failed,
            hasMore: summary.hasMore,

            errorCode: finalErrorCode,
            errorMessage: lastError,
          },
        });

      if (run.count !== 1) {
        throw leaseLost(
          "Synchronization run is no longer active.",
        );
      }

      return {
        ...summary,
        runId: lease.runId,
        mode,
        status,

        startedAt:
          lease.startedAt.toISOString(),

        completedAt:
          completedAt.toISOString(),

        durationMs,
      };
    },

    TRANSACTION_OPTIONS,
  );
}

export async function failGmailSync({
  lease,
  errorCode,
  errorMessage,
}: FailGmailSyncInput): Promise<void> {
  await prisma.$transaction(
    async (tx) => {
      await lockIntegration(
        tx,
        lease.userId,
        lease.integrationId,
      );

      const completedAt = new Date();

      const durationMs = Math.max(
        0,
        completedAt.getTime() -
          lease.startedAt.getTime(),
      );

      const integration =
        await tx.emailIntegration.findFirst({
          where: activeLeaseWhere(
            lease,
            completedAt,
          ),

          select: {
            consecutiveSyncFailures: true,
          },
        });

      if (integration) {
        const consecutiveSyncFailures =
          integration.consecutiveSyncFailures + 1;

        const authorizationFailed =
          errorCode === "AUTHORIZATION_FAILED";

        const nextSyncAt =
          authorizationFailed
            ? null
            : addMinutes(
                completedAt,
                calculateRetryDelay(
                  consecutiveSyncFailures,
                ),
              );

        await tx.emailIntegration.updateMany({
          where: activeLeaseWhere(lease),

          data: {
            syncLeaseId: null,
            syncLeaseExpiresAt: null,

            consecutiveSyncFailures,
            nextSyncAt,

            lastError: errorMessage,

            ...(authorizationFailed
              ? {
                  autoSyncEnabled: false,
                }
              : {}),
          },
        });
      }

      // Failed executions intentionally preserve
      // their active batches and queue items.
      //
      // A stale worker can close its own run,
      // but cannot release another worker's lease.
      await tx.emailSyncRun.updateMany({
        where: {
          id: lease.runId,
          userId: lease.userId,
          integrationId: lease.integrationId,
          leaseId: lease.leaseId,
          status: "RUNNING",
        },

        data: {
          status: "FAILED",
          completedAt,
          durationMs,
          errorCode,
          errorMessage,
        },
      });
    },

    TRANSACTION_OPTIONS,
  );
}