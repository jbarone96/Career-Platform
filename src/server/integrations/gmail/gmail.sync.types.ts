import type {
  EmailSyncMode,
  EmailSyncTrigger,
  EmailSyncRunStatus,
} from "@/generated/prisma/client";

export interface GmailSyncOptions {
  trigger?: EmailSyncTrigger;
  forceFull?: boolean;
}

export interface GmailSyncSummary {
  matchedMessages: number;
  createdApplications: number;
  matchedApplications: number;
  needsReview: number;
  ignored: number;
  duplicates: number;
  failed: number;
  hasMore: boolean;
  lookbackDays: number;
}

export interface GmailSyncResult
  extends GmailSyncSummary {
  runId: string;
  mode: EmailSyncMode;
  status: EmailSyncRunStatus;
  startedAt: string;
  completedAt: string;
  durationMs: number;
}

export interface GmailSyncLease {
  userId: string;
  integrationId: string;
  leaseId: string;
  runId: string;
  mode: EmailSyncMode;
  trigger: EmailSyncTrigger;
  startedAt: Date;
  expiresAt: Date;
}

export interface AcquireGmailSyncLeaseInput {
  userId: string;
  integrationId: string;
  trigger: EmailSyncTrigger;
  forceFull?: boolean;
}

export interface CompleteGmailSyncInput {
  lease: GmailSyncLease;
  summary: GmailSyncSummary;
  mode: EmailSyncMode;

  endHistoryId?: string | null;

  errorCode?: string;
  errorMessage?: string;
}

export interface FailGmailSyncInput {
  lease: GmailSyncLease;
  errorCode: string;
  errorMessage: string;
}

export function createEmptySyncSummary(
  lookbackDays: number,
): GmailSyncSummary {
  return {
    matchedMessages: 0,
    createdApplications: 0,
    matchedApplications: 0,
    needsReview: 0,
    ignored: 0,
    duplicates: 0,
    failed: 0,
    hasMore: false,
    lookbackDays,
  };
}