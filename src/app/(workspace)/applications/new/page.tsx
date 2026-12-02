import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { requireUser } from "@/server/auth/require-user";
import { PageContainer } from "@/components/layout/page-container";

import { ApplicationForm } from "@/features/applications/components/application-form";

async function NewApplicationContent() {
  await requireUser();

  return (
    <PageContainer className="max-w-[1100px]">
      <Link
        href="/applications"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Applications
      </Link>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          New application
        </h1>

        <p className="mt-1 text-sm text-muted-foreground">
          Track a new opportunity in your career pipeline.
        </p>
      </div>

      <ApplicationForm />
    </PageContainer>
  );
}

export default function NewApplicationPage() {
  return (
    <Suspense fallback={null}>
      <NewApplicationContent />
    </Suspense>
  );
}