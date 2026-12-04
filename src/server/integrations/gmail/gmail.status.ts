import "server-only";

import { prisma } from "@/server/db/client";

import {
  isGmailBackgroundSyncEnabled,
} from "@/server/jobs/gmail-jobs.config";

const SYNC_HISTORY_LIMIT = 10;

export async function getGmailIntegrationStatus(
  userId: string,
) {
  const now = new Date();

  const integrations =
    await prisma.emailIntegration.findMany({
      where: {
        userId,
        provider: "GMAIL",
      },

      select: {
        id: true,
        email: true,
        provider: true,
        status: true,
        createdAt: true,

        autoSyncEnabled: true,
        lastSyncedAt: true,
        lastSyncAttemptAt: true,
        nextSyncAt: true,
        consecutiveSyncFailures: true,

        syncLeaseId: true,
        syncLeaseExpiresAt: true,

        syncBatches: {
          where: {
            userId,
            activeKey: "ACTIVE",

            status: {
              in: [
                "DISCOVERING",
                "PROCESSING",
              ],
            },
          },

          select: {
            id: true,
            mode: true,
            status: true,
            discoveryPages: true,
            createdAt: true,
            updatedAt: true,
            lastErrorCode: true,
          },

          take: 1,
        },

        syncRuns: {
          where: {
            userId,
          },

          orderBy: [
            {
              startedAt: "desc",
            },
            {
              id: "desc",
            },
          ],

          take: SYNC_HISTORY_LIMIT,

          select: {
            id: true,
            trigger: true,
            mode: true,
            status: true,

            startedAt: true,
            completedAt: true,
            durationMs: true,

            matchedMessages: true,
            createdApplications: true,
            matchedApplications: true,
            needsReview: true,
            ignored: true,
            duplicates: true,
            failed: true,
            hasMore: true,

            errorCode: true,
          },
        },
      },

      orderBy: [
        {
          createdAt: "desc",
        },
        {
          id: "desc",
        },
      ],
    });

  const activeBatchIds =
    integrations.flatMap(
      (integration) =>
        integration.syncBatches.map(
          (batch) => batch.id,
        ),
    );

  const queueCounts =
    activeBatchIds.length > 0
      ? await prisma.emailSyncQueueItem.groupBy({
          by: [
            "batchId",
            "status",
          ],

          where: {
            userId,

            batchId: {
              in: activeBatchIds,
            },
          },

          _count: {
            _all: true,
          },
        })
      : [];

  const backgroundSyncEnabled =
    isGmailBackgroundSyncEnabled();

  const accounts = integrations.map(
    (integration) => {
      const batch =
        integration.syncBatches[0];

      const progress = {
        pending: 0,
        ready: 0,
        processed: 0,
        ignored: 0,
        total: 0,
        remaining: 0,
      };

      if (batch) {
        for (const entry of queueCounts) {
          if (
            entry.batchId !== batch.id
          ) {
            continue;
          }

          const count =
            entry._count._all;

          switch (entry.status) {
            case "PENDING":
              progress.pending += count;
              break;

            case "READY":
              progress.ready += count;
              break;

            case "PROCESSED":
              progress.processed += count;
              break;

            case "IGNORED":
              progress.ignored += count;
              break;
          }

          progress.total += count;
        }
      }

      progress.remaining =
        progress.pending +
        progress.ready;

      const isSyncing =
        integration.status === "ACTIVE" &&
        integration.syncLeaseId !== null &&
        integration.syncLeaseExpiresAt !== null &&
        integration.syncLeaseExpiresAt > now;

      const automaticSyncAvailable =
        backgroundSyncEnabled &&
        integration.status === "ACTIVE" &&
        integration.autoSyncEnabled;

      return {
        id: integration.id,
        email: integration.email,
        provider: integration.provider,
        status: integration.status,

        createdAt:
          integration.createdAt.toISOString(),

        autoSyncEnabled:
          integration.autoSyncEnabled,

        automaticSyncAvailable,

        isSyncing,

        lastSyncedAt:
          integration.lastSyncedAt
            ?.toISOString() ?? null,

        lastSyncAttemptAt:
          integration.lastSyncAttemptAt
            ?.toISOString() ?? null,

        nextSyncAt:
          integration.nextSyncAt
            ?.toISOString() ?? null,

        consecutiveSyncFailures:
          integration.consecutiveSyncFailures,

        activeBatch: batch
          ? {
              id: batch.id,
              mode: batch.mode,
              status: batch.status,

              discoveryPages:
                batch.discoveryPages,

              createdAt:
                batch.createdAt.toISOString(),

              updatedAt:
                batch.updatedAt.toISOString(),

              lastErrorCode:
                batch.lastErrorCode,

              progress,
            }
          : null,

        syncHistory:
          integration.syncRuns.map(
            (run) => ({
              ...run,

              startedAt:
                run.startedAt.toISOString(),

              completedAt:
                run.completedAt
                  ?.toISOString() ?? null,
            }),
          ),
      };
    },
  );

  return {
    connected: accounts.some(
      (account) =>
        account.status === "ACTIVE",
    ),

    backgroundSyncEnabled,

    integrations: accounts,

    fetchedAt: now.toISOString(),
  };
}

export type GmailIntegrationStatusResponse =
  Awaited<
    ReturnType<
      typeof getGmailIntegrationStatus
    >
  >;

export type GmailIntegrationStatus =
  GmailIntegrationStatusResponse[
    "integrations"
  ][number];

export type GmailSyncHistoryEntry =
  GmailIntegrationStatus[
    "syncHistory"
  ][number];