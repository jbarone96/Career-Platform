export const GMAIL_SCOPES = [
  "https://www.googleapis.com/auth/gmail.readonly",
] as const;

export const GMAIL_SYNC_CONFIG = {
  initialLookbackDays: 30,

  pageSize: 100,
  maxMessagesPerSync: 500,
  concurrency: 5,

  classifierVersion: "2.1.1",

  // Background synchronization
  syncIntervalMinutes: 15,

  // Distributed synchronization lease
  leaseDurationMs: 5 * 60 * 1000,
  leaseRenewalIntervalMs: 60 * 1000,

  // Recovery and retries
  recoveryOverlapMinutes: 60,
  partialSyncRetryMinutes: 2,
  initialRetryMinutes: 5,
  maxRetryMinutes: 360,

  // Gmail History API
  historyPageSize: 500,
} as const;

export const GMAIL_ROUTES = {
  connect: "/api/integrations/gmail/connect",
  callback: "/api/integrations/gmail/callback",
  disconnect: "/api/integrations/gmail/disconnect",
  sync: "/api/integrations/gmail/sync",
  status: "/api/integrations/gmail/status",
  settings: "/settings/integrations",
} as const;