-- CreateEnum
CREATE TYPE "EmailSyncBatchStatus" AS ENUM ('DISCOVERING', 'PROCESSING', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "EmailSyncQueueStatus" AS ENUM ('PENDING', 'READY', 'PROCESSED', 'IGNORED');

-- CreateTable
CREATE TABLE "email_sync_batches" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "integrationId" TEXT NOT NULL,
    "mode" "EmailSyncMode" NOT NULL,
    "status" "EmailSyncBatchStatus" NOT NULL DEFAULT 'DISCOVERING',
    "activeKey" TEXT,
    "windowStartAt" TIMESTAMP(3),
    "windowEndAt" TIMESTAMP(3),
    "startHistoryId" TEXT,
    "endHistoryId" TEXT,
    "nextPageToken" TEXT,
    "discoveryCompletedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "discoveryPages" INTEGER NOT NULL DEFAULT 0,
    "lastErrorCode" TEXT,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "email_sync_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_sync_queue_items" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "providerMessageId" TEXT NOT NULL,
    "status" "EmailSyncQueueStatus" NOT NULL DEFAULT 'PENDING',
    "receivedAt" TIMESTAMP(3),
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "lastAttemptAt" TIMESTAMP(3),
    "processedAt" TIMESTAMP(3),
    "lastErrorCode" TEXT,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "email_sync_queue_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "email_sync_batches_userId_integrationId_status_idx" ON "email_sync_batches"("userId", "integrationId", "status");

-- CreateIndex
CREATE INDEX "email_sync_batches_status_updatedAt_idx" ON "email_sync_batches"("status", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "email_sync_batches_userId_id_key" ON "email_sync_batches"("userId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "email_sync_batches_userId_integrationId_activeKey_key" ON "email_sync_batches"("userId", "integrationId", "activeKey");

-- CreateIndex
CREATE INDEX "email_sync_queue_items_userId_batchId_status_idx" ON "email_sync_queue_items"("userId", "batchId", "status");

-- CreateIndex
CREATE INDEX "email_sync_queue_items_batchId_status_receivedAt_idx" ON "email_sync_queue_items"("batchId", "status", "receivedAt");

-- CreateIndex
CREATE UNIQUE INDEX "email_sync_queue_items_batchId_providerMessageId_key" ON "email_sync_queue_items"("batchId", "providerMessageId");

-- AddForeignKey
ALTER TABLE "email_sync_batches" ADD CONSTRAINT "email_sync_batches_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_sync_batches" ADD CONSTRAINT "email_sync_batches_userId_integrationId_fkey" FOREIGN KEY ("userId", "integrationId") REFERENCES "email_integrations"("userId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_sync_queue_items" ADD CONSTRAINT "email_sync_queue_items_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_sync_queue_items" ADD CONSTRAINT "email_sync_queue_items_userId_batchId_fkey" FOREIGN KEY ("userId", "batchId") REFERENCES "email_sync_batches"("userId", "id") ON DELETE CASCADE ON UPDATE CASCADE;
