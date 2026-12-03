import "server-only";

import { prisma } from "@/server/db/client";

import { inngest } from "../client";

import {
  JOB_EVENTS,
  gmailSyncRequestedSchema,
} from "../events";

import {
  GMAIL_JOB_CONFIG,
  isGmailBackgroundSyncEnabled,
} from "../gmail-jobs.config";

import {
  syncGmail,
} from "@/server/integrations/gmail/gmail.sync";

import {
  GmailSyncError,
} from "@/server/integrations/gmail/gmail.sync.errors";

export const syncGmailJob =
  inngest.createFunction(
    {
      id: "sync-gmail",

      name: "Synchronize Gmail Account",

      triggers: {
        event: JOB_EVENTS.GMAIL_SYNC_REQUESTED,
      },

      concurrency: [
        {
          limit:
            GMAIL_JOB_CONFIG.workerConcurrency,
        },
        {
          limit:
            GMAIL_JOB_CONFIG.perIntegrationConcurrency,

          key: "event.data.integrationId",
        },
      ],

      retries:
        GMAIL_JOB_CONFIG.workerRetries,
    },

    async ({ event, step }) => {
      if (!isGmailBackgroundSyncEnabled()) {
        return {
          success: true,
          skipped: true,
          reason: "BACKGROUND_SYNC_DISABLED",
        };
      }

      const parsed =
        gmailSyncRequestedSchema.safeParse(
          event.data,
        );

      if (!parsed.success) {
        return {
          success: false,
          skipped: true,
          reason: "INVALID_EVENT_PAYLOAD",
        };
      }

      const {
        userId,
        integrationId,
        trigger,
      } = parsed.data;

      return step.run(
        "synchronize-gmail-account",

        async () => {
          if (!isGmailBackgroundSyncEnabled()) {
            return {
              success: true,
              skipped: true,
              reason: "BACKGROUND_SYNC_DISABLED",
            };
          }

          const now = new Date();

          const integration =
            await prisma.emailIntegration.findFirst({
              where: {
                id: integrationId,
                userId,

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
              },
            });

          if (!integration) {
            return {
              success: true,
              skipped: true,
              reason: "INTEGRATION_NOT_ELIGIBLE",
            };
          }

          try {
            const result = await syncGmail(
              userId,
              integrationId,
              {
                trigger,
              },
            );

            return {
              success:
                result.status === "COMPLETED",

              skipped: false,

              runId: result.runId,
              mode: result.mode,
              status: result.status,

              matchedMessages:
                result.matchedMessages,

              createdApplications:
                result.createdApplications,

              matchedApplications:
                result.matchedApplications,

              needsReview:
                result.needsReview,

              ignored:
                result.ignored,

              duplicates:
                result.duplicates,

              failed:
                result.failed,

              hasMore:
                result.hasMore,

              durationMs:
                result.durationMs,
            };
          } catch (error) {
            if (error instanceof GmailSyncError) {
              switch (error.code) {
                case "SYNC_IN_PROGRESS":
                case "SYNC_NOT_DUE":
                case "INTEGRATION_NOT_FOUND":
                case "INTEGRATION_INACTIVE":
                case "AUTO_SYNC_DISABLED":
                case "LEASE_LOST":
                  return {
                    success: true,
                    skipped: true,
                    reason: error.code,
                  };

                default:
                  throw new Error(
                    `Gmail synchronization failed: ${error.code}`,
                  );
              }
            }

            throw new Error(
              "Unexpected Gmail synchronization failure.",
            );
          }
        },
      );
    },
  );