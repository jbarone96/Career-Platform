import { Suspense } from "react";
import Link from "next/link";

import {
  Settings2,
} from "lucide-react";

import { requireUser } from "@/server/auth/require-user";

import {
  getEmailReviewQueue,
} from "@/server/repositories/email.repository";

import {
  PageContainer,
} from "@/components/layout/page-container";

import {
  EmailReviewQueue,
} from "@/features/inbox/components/email-review-queue";

function ReviewQueueSkeleton() {
  return (
    <PageContainer>
      <div className="animate-pulse space-y-6">
        <div className="space-y-3">
          <div className="h-8 w-56 rounded bg-surface-elevated" />
          <div className="h-4 w-80 max-w-full rounded bg-surface-elevated" />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          {Array.from({
            length: 3,
          }).map((_, index) => (
            <div
              key={index}
              className="surface-card h-24"
            />
          ))}
        </div>

        <div className="grid gap-5 xl:grid-cols-2">
          {Array.from({
            length: 4,
          }).map((_, index) => (
            <div
              key={index}
              className="surface-card h-96"
            />
          ))}
        </div>
      </div>
    </PageContainer>
  );
}

async function ReviewQueueContent() {
  const user = await requireUser();

  const data = await getEmailReviewQueue(
    user.id,
  );

  return (
    <PageContainer>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">
            Email review queue
          </h1>

          <p className="mt-2 text-sm text-muted-foreground">
            Review, correct and approve application
            emails detected by your Gmail integration.
          </p>
        </div>

        <Link
          href="/settings/integrations"
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-border px-4 text-sm font-medium transition-colors hover:bg-surface-elevated"
        >
          <Settings2 className="size-4" />
          Integration settings
        </Link>
      </div>

      <EmailReviewQueue data={data} />
    </PageContainer>
  );
}

export default function ReviewQueuePage() {
  return (
    <Suspense fallback={<ReviewQueueSkeleton />}>
      <ReviewQueueContent />
    </Suspense>
  );
}