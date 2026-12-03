-- CreateEnum
CREATE TYPE "EmailSyncTrigger" AS ENUM ('MANUAL', 'SCHEDULED', 'RETRY', 'WEBHOOK');

-- CreateEnum
CREATE TYPE "EmailSyncMode" AS ENUM ('FULL', 'INCREMENTAL', 'RECOVERY');

-- CreateEnum
CREATE TYPE "EmailSyncRunStatus" AS ENUM ('RUNNING', 'COMPLETED', 'PARTIAL', 'FAILED', 'SKIPPED');

-- AlterTable
ALTER TABLE "email_integrations" ADD COLUMN     "autoSyncEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "consecutiveSyncFailures" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "lastSyncAttemptAt" TIMESTAMP(3),
ADD COLUMN     "nextSyncAt" TIMESTAMP(3),
ADD COLUMN     "syncLeaseExpiresAt" TIMESTAMP(3),
ADD COLUMN     "syncLeaseId" TEXT,
ADD COLUMN     "syncStartHistoryId" TEXT,
ADD COLUMN     "syncWindowEndAt" TIMESTAMP(3),
ADD COLUMN     "syncWindowStartAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "email_sync_runs" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "integrationId" TEXT NOT NULL,
    "trigger" "EmailSyncTrigger" NOT NULL,
    "mode" "EmailSyncMode" NOT NULL,
    "status" "EmailSyncRunStatus" NOT NULL DEFAULT 'RUNNING',
    "leaseId" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "durationMs" INTEGER,
    "startHistoryId" TEXT,
    "endHistoryId" TEXT,
    "matchedMessages" INTEGER NOT NULL DEFAULT 0,
    "createdApplications" INTEGER NOT NULL DEFAULT 0,
    "matchedApplications" INTEGER NOT NULL DEFAULT 0,
    "needsReview" INTEGER NOT NULL DEFAULT 0,
    "ignored" INTEGER NOT NULL DEFAULT 0,
    "duplicates" INTEGER NOT NULL DEFAULT 0,
    "failed" INTEGER NOT NULL DEFAULT 0,
    "hasMore" BOOLEAN NOT NULL DEFAULT false,
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "email_sync_runs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "email_sync_runs_userId_startedAt_idx" ON "email_sync_runs"("userId", "startedAt");

-- CreateIndex
CREATE INDEX "email_sync_runs_userId_integrationId_startedAt_idx" ON "email_sync_runs"("userId", "integrationId", "startedAt");

-- CreateIndex
CREATE INDEX "email_sync_runs_integrationId_status_idx" ON "email_sync_runs"("integrationId", "status");

-- CreateIndex
CREATE INDEX "email_sync_runs_status_startedAt_idx" ON "email_sync_runs"("status", "startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "email_sync_runs_userId_id_key" ON "email_sync_runs"("userId", "id");

-- CreateIndex
CREATE INDEX "email_integrations_provider_status_autoSyncEnabled_nextSync_idx" ON "email_integrations"("provider", "status", "autoSyncEnabled", "nextSyncAt");

-- CreateIndex
CREATE INDEX "email_integrations_syncLeaseExpiresAt_idx" ON "email_integrations"("syncLeaseExpiresAt");

-- AddForeignKey
ALTER TABLE "email_sync_runs" ADD CONSTRAINT "email_sync_runs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_sync_runs" ADD CONSTRAINT "email_sync_runs_userId_integrationId_fkey" FOREIGN KEY ("userId", "integrationId") REFERENCES "email_integrations"("userId", "id") ON DELETE CASCADE ON UPDATE CASCADE;
