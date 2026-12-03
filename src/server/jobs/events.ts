import "server-only";

import { z } from "zod";

export const JOB_EVENTS = {
  GMAIL_SYNC_REQUESTED: "gmail/sync.requested",
} as const;

export const gmailSyncRequestedSchema = z.object({
  userId: z.string().min(1),

  integrationId: z.string().min(1),

  trigger: z.enum([
    "SCHEDULED",
    "RETRY",
  ]),
});

export type GmailSyncRequestedData = z.infer<
  typeof gmailSyncRequestedSchema
>;

export function createGmailSyncRequestedEvent(
  data: GmailSyncRequestedData,
) {
  return {
    name: JOB_EVENTS.GMAIL_SYNC_REQUESTED,

    data: gmailSyncRequestedSchema.parse(data),
  };
}