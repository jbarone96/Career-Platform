import "server-only";

export const GMAIL_JOB_CONFIG = {
  schedulerCron: "* * * * *",

  schedulerBatchSize: 25,

  workerConcurrency: 5,

  perIntegrationConcurrency: 1,

  schedulerRetries: 2,

  workerRetries: 0,
} as const;

export function isGmailBackgroundSyncEnabled(): boolean {
  return (
    process.env.GMAIL_BACKGROUND_SYNC_ENABLED === "true"
  );
}