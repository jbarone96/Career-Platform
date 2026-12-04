-- AlterTable
ALTER TABLE "email_sync_batches" ADD COLUMN     "visitedPageTokenHashes" TEXT[] DEFAULT ARRAY[]::TEXT[];
