import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { requireUser } from "@/server/auth/require-user";
import { getApplication } from "@/server/services/application.service";

import { PageContainer } from "@/components/layout/page-container";

import { ApplicationForm } from "@/features/applications/components/application-form";

import type { EditableApplication } from "@/features/applications/application.types";

interface EditApplicationPageProps {
  params: Promise<{ id: string }>;
}

function EditApplicationSkeleton() {
  return (
    <PageContainer>
      <div className="animate-pulse space-y-6">
        <div className="h-4 w-36 rounded bg-surface-elevated" />

        <div className="space-y-3">
          <div className="h-8 w-64 rounded bg-surface-elevated" />

          <div className="h-4 w-full max-w-md rounded bg-surface-elevated" />
        </div>

        {[1, 2, 3].map((section) => (
          <div
            key={section}
            className="surface-card space-y-5 p-6"
          >
            <div className="h-5 w-40 rounded bg-surface-elevated" />

            <div className="grid gap-5 md:grid-cols-2">
              {[1, 2, 3, 4].map((field) => (
                <div
                  key={field}
                  className="space-y-2"
                >
                  <div className="h-4 w-24 rounded bg-surface-elevated" />

                  <div className="h-10 w-full rounded-lg bg-surface-elevated" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </PageContainer>
  );
}

async function EditApplicationContent({
  params,
}: EditApplicationPageProps) {
  const user = await requireUser();
  const { id } = await params;

  const application = await getApplication(
    user.id,
    id,
  );

  if (!application) {
    notFound();
  }

  const editableApplication: EditableApplication = {
    id: application.id,

    company: application.company.name,
    title: application.title,

    jobUrl: application.jobUrl,
    requisitionId: application.requisitionId,
    description: application.description,

    status: application.status,
    source: application.source,
    priority: application.priority,
    employmentType: application.employmentType,
    workLocation: application.workLocation,
    experienceLevel: application.experienceLevel,

    location: application.location,

    salaryMin: application.salaryMin,
    salaryMax: application.salaryMax,
    targetSalary: application.targetSalary,
    currency: application.currency,

    appliedAt:
      application.appliedAt?.toISOString() ?? null,

    resumeVersion: application.resumeVersion,
    coverLetterUsed: application.coverLetterUsed,
  };

  return (
    <PageContainer>
      <Link
        href={`/applications/${id}`}
        className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Back to application
      </Link>

      <div>
        <h1 className="text-3xl font-semibold tracking-tight">
          Edit application
        </h1>

        <p className="mt-2 text-sm text-muted-foreground">
          Update your application for{" "}
          {application.title} at{" "}
          {application.company.name}.
        </p>
      </div>

      <ApplicationForm
        key={application.id}
        application={editableApplication}
      />
    </PageContainer>
  );
}

export default function EditApplicationPage(
  props: EditApplicationPageProps,
) {
  return (
    <Suspense fallback={<EditApplicationSkeleton />}>
      <EditApplicationContent {...props} />
    </Suspense>
  );
}