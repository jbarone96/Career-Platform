import { Suspense } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";

import { PageContainer } from "@/components/layout/page-container";
import { requireUser } from "@/server/auth/require-user";

async function DashboardContent() {
  const user = await requireUser();

  const firstName =
    user.name?.trim().split(/\s+/)[0] ?? "there";

  return (
    <PageContainer>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Career Overview
          </h1>

          <p className="mt-1 text-sm text-muted-foreground">
            Welcome back, {firstName}. Here&apos;s your
            career intelligence overview.
          </p>
        </div>

        <Link
          href="/applications/new"
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
        >
          <Plus className="size-4" />
          Add application
        </Link>
      </div>

      <div className="surface-card flex min-h-72 flex-col items-center justify-center gap-3 p-8 text-center">
        <h2 className="text-lg font-semibold">
          Your career command center
        </h2>

        <p className="max-w-md text-sm text-muted-foreground">
          Your application metrics, conversion rates,
          interview activity, and career goals will
          appear here.
        </p>
      </div>
    </PageContainer>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={null}>
      <DashboardContent />
    </Suspense>
  );
}