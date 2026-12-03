import { serve } from "inngest/next";

import { inngest } from "@/server/jobs/client";

import {
  healthCheck,
} from "@/server/jobs/functions/health-check";

import {
  scheduleGmailSync,
} from "@/server/jobs/functions/schedule-gmail-sync";

import {
  syncGmailJob,
} from "@/server/jobs/functions/sync-gmail";

export const { GET, POST, PUT } = serve({
  client: inngest,

  functions: [
    healthCheck,
    scheduleGmailSync,
    syncGmailJob,
  ],
});