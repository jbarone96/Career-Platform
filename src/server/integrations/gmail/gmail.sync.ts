import "server-only";

import { runGmailSync } from "./gmail.sync.engine";

import type {
  GmailSyncOptions,
  GmailSyncResult,
} from "./gmail.sync.types";

export async function syncGmail(
  userId: string,
  integrationId: string,
  options: GmailSyncOptions = {},
): Promise<GmailSyncResult> {
  return runGmailSync(
    userId,
    integrationId,
    options,
  );
}