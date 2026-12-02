import { Suspense } from "react";
import Link from "next/link";

import { Plus } from "lucide-react";

import { requireUser } from "@/server/auth/require-user";
import { listApplications } from "@/server/services/application.service";

import { PageContainer } from "@/components/layout/page-container";

import { ApplicationTable } from "@/features/applications/components/application-table";

async function ApplicationsContent() {
  const user = await requireUser();

  const applications = await listApplications(user.id);

  return (
    <PageContainer>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">
            Applications
          </h1>

          <p className="mt-1 text-sm text-muted-foreground">
            Manage and track your career opportunities.
          </p>
        </div>

        <Link
          href="/applications/new"
          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
        >
          <Plus className="size-4" />
          Add application
        </Link>
      </div>

      <ApplicationTable applications={applications} />
    </PageContainer>
  );
}

function ApplicationsSkeleton() {
  return (
    <PageContainer>
      <div className="h-16 animate-pulse rounded-lg bg-card" />

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={index}
            className="h-28 animate-pulse rounded-lg border border-border bg-card"
          />
        ))}
      </div>

      <div className="h-[500px] animate-pulse rounded-lg border border-border bg-card" />
    </PageContainer>
  );
}

export default function ApplicationsPage() {
  return (
    <Suspense fallback={<ApplicationsSkeleton />}>
      <ApplicationsContent />
    </Suspense>
  );
}