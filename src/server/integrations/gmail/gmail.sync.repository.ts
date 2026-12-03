import "server-only";

import { randomUUID } from "node:crypto";

import { prisma } from "@/server/db/client";

import type {
  EmailSyncMode,
  EmailSyncRunStatus,
} from "@/generated/prisma/client";

import { GMAIL_SYNC_CONFIG } from "./gmail.constants";

import { GmailSyncError } from "./gmail.sync.errors";

import type {
  AcquireGmailSyncLeaseInput,
  CompleteGmailSyncInput,
  FailGmailSyncInput,
  GmailSyncLease,
  GmailSyncResult,
} from "./gmail.sync.types";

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

export async function acquireGmailSyncLease({
  userId,
  integrationId,
  trigger,
  forceFull = false,
}: AcquireGmailSyncLeaseInput): Promise<GmailSyncLease> {
  return prisma.$transaction(
    async (tx) => {
      // Serialize lease acquisition for this integration.
      await tx.$queryRaw`
        SELECT pg_advisory_xact_lock(
          hashtext(${`gmail-sync:${integrationId}`})
        )::text
      `;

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

      if (
        trigger !== "MANUAL" &&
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

      const leaseId = randomUUID();

      const expiresAt = new Date(
        now.getTime() +
          GMAIL_SYNC_CONFIG.leaseDurationMs,
      );

      const mode: EmailSyncMode =
        forceFull
          ? "FULL"
          : integration.historyId
            ? "INCREMENTAL"
            : "FULL";

      const acquired =
        await tx.emailIntegration.updateMany({
          where: {
            id: integrationId,
            userId,
            provider: "GMAIL",
            status: "ACTIVE",

            ...(trigger !== "MANUAL"
              ? { autoSyncEnabled: true }
              : {}),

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

      // Close abandoned runs from expired leases.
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
          startHistoryId: integration.historyId,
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
    {
      timeout: 15000,
    },
  );
}

export async function renewGmailSyncLease(
  lease: GmailSyncLease,
): Promise<Date> {
  const now = new Date();

  const expiresAt = new Date(
    now.getTime() +
      GMAIL_SYNC_CONFIG.leaseDurationMs,
  );

  const result =
    await prisma.emailIntegration.updateMany({
      where: {
        id: lease.integrationId,
        userId: lease.userId,
        provider: "GMAIL",
        status: "ACTIVE",

        syncLeaseId: lease.leaseId,

        syncLeaseExpiresAt: {
          gt: now,
        },

        ...(lease.trigger !== "MANUAL"
          ? { autoSyncEnabled: true }
          : {}),
      },
      data: {
        syncLeaseExpiresAt: expiresAt,
      },
    });

  if (result.count !== 1) {
    throw new GmailSyncError(
      "LEASE_LOST",
      "The synchronization lease is no longer valid.",
      true,
    );
  }

  return expiresAt;
}

export async function assertGmailSyncLease(
  lease: GmailSyncLease,
): Promise<void> {
  const integration =
    await prisma.emailIntegration.findFirst({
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
      select: {
        id: true,
      },
    });

  if (!integration) {
    throw new GmailSyncError(
      "LEASE_LOST",
      "The synchronization lease is no longer valid.",
      true,
    );
  }
}

export async function completeGmailSync({
  lease,
  summary,
  mode,
  endHistoryId,
  errorCode,
  errorMessage,
}: CompleteGmailSyncInput): Promise<GmailSyncResult> {
  const completedAt = new Date();

  const durationMs =
    completedAt.getTime() -
    lease.startedAt.getTime();

  const successful =
    summary.failed === 0 &&
    !summary.hasMore;

  const status: EmailSyncRunStatus =
    successful
      ? "COMPLETED"
      : "PARTIAL";

  return prisma.$transaction(
    async (tx) => {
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
          },
          select: {
            consecutiveSyncFailures: true,
          },
        });

      if (!integration) {
        throw new GmailSyncError(
          "LEASE_LOST",
          "Cannot finalize an expired synchronization.",
          true,
        );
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

      const updated =
        await tx.emailIntegration.updateMany({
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
          data: {
            syncLeaseId: null,
            syncLeaseExpiresAt: null,

            consecutiveSyncFailures,
            nextSyncAt,
            lastError,

            ...(successful
              ? {
                  lastSyncedAt: completedAt,

                  ...(endHistoryId
                    ? { historyId: endHistoryId }
                    : {}),

                  syncPageToken: null,
                  syncWindowStartAt: null,
                  syncWindowEndAt: null,
                  syncStartHistoryId: null,
                }
              : {}),
          },
        });

      if (updated.count !== 1) {
        throw new GmailSyncError(
          "LEASE_LOST",
          "Synchronization ownership changed.",
          true,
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

            errorCode:
              errorCode ??
              (
                summary.failed > 0
                  ? "MESSAGE_PROCESSING_FAILED"
                  : null
              ),

            errorMessage: lastError,
          },
        });

      if (run.count !== 1) {
        throw new GmailSyncError(
          "LEASE_LOST",
          "Synchronization run is no longer active.",
          true,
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
    {
      timeout: 15000,
    },
  );
}

export async function failGmailSync({
  lease,
  errorCode,
  errorMessage,
}: FailGmailSyncInput): Promise<void> {
  const completedAt = new Date();

  const durationMs =
    completedAt.getTime() -
    lease.startedAt.getTime();

  await prisma.$transaction(
    async (tx) => {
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
          },
          select: {
            consecutiveSyncFailures: true,
          },
        });

      if (integration) {
        const consecutiveSyncFailures =
          integration.consecutiveSyncFailures + 1;

        const nextSyncAt = addMinutes(
          completedAt,
          calculateRetryDelay(
            consecutiveSyncFailures,
          ),
        );

        await tx.emailIntegration.updateMany({
          where: {
            id: lease.integrationId,
            userId: lease.userId,
            provider: "GMAIL",
            status: "ACTIVE",
            syncLeaseId: lease.leaseId,
            syncLeaseExpiresAt: {
              gt: new Date(),
            },
          },
          data: {
            syncLeaseId: null,
            syncLeaseExpiresAt: null,

            consecutiveSyncFailures,
            nextSyncAt,

            lastError: errorMessage,
          },
        });
      }

      // A stale worker may close its own run,
      // but must never release another worker's lease.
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
    {
      timeout: 15000,
    },
  );
}