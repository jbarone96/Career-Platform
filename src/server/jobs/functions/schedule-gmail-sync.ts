import "server-only";

import { prisma } from "@/server/db/client";

import { inngest } from "../client";

import {
  createGmailSyncRequestedEvent,
} from "../events";

import {
  GMAIL_JOB_CONFIG,
  isGmailBackgroundSyncEnabled,
} from "../gmail-jobs.config";

export const scheduleGmailSync =
  inngest.createFunction(
    {
      id: "schedule-gmail-sync",

      name: "Schedule Gmail Synchronization",

      triggers: {
        cron: GMAIL_JOB_CONFIG.schedulerCron,
      },

      concurrency: {
        limit: 1,
      },

      retries:
        GMAIL_JOB_CONFIG.schedulerRetries,
    },

    async ({ step }) => {
      if (!isGmailBackgroundSyncEnabled()) {
        return {
          success: true,
          skipped: true,
          reason: "BACKGROUND_SYNC_DISABLED",
          dispatched: 0,
        };
      }

      const integrations = await step.run(
        "find-due-gmail-integrations",

        async () => {
          const now = new Date();

          return prisma.emailIntegration.findMany({
            where: {
              provider: "GMAIL",

              status: "ACTIVE",

              autoSyncEnabled: true,

              encryptedRefreshToken: {
                not: null,
              },

              AND: [
                {
                  OR: [
                    {
                      nextSyncAt: null,
                    },
                    {
                      nextSyncAt: {
                        lte: now,
                      },
                    },
                  ],
                },
                {
                  OR: [
                    {
                      syncLeaseId: null,
                    },
                    {
                      syncLeaseExpiresAt: null,
                    },
                    {
                      syncLeaseExpiresAt: {
                        lte: now,
                      },
                    },
                  ],
                },
              ],
            },

            select: {
              id: true,
              userId: true,
              consecutiveSyncFailures: true,
            },

            orderBy: [
              {
                nextSyncAt: {
                  sort: "asc",
                  nulls: "first",
                },
              },
              {
                id: "asc",
              },
            ],

            take:
              GMAIL_JOB_CONFIG.schedulerBatchSize,
          });
        },
      );

      if (integrations.length === 0) {
        return {
          success: true,
          skipped: false,
          dispatched: 0,
          reason: "NO_DUE_INTEGRATIONS",
        };
      }

      if (!isGmailBackgroundSyncEnabled()) {
        return {
          success: true,
          skipped: true,
          reason: "BACKGROUND_SYNC_DISABLED",
          dispatched: 0,
        };
      }

      const events = integrations.map(
        (integration) =>
          createGmailSyncRequestedEvent({
            userId: integration.userId,

            integrationId:
              integration.id,

            trigger:
              integration.consecutiveSyncFailures > 0
                ? "RETRY"
                : "SCHEDULED",
          }),
      );

      await step.sendEvent(
        "dispatch-gmail-sync-events",
        events,
      );

      return {
        success: true,
        skipped: false,
        dispatched: events.length,
      };
    },
  );