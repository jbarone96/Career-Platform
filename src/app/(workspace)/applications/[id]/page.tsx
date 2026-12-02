import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";

import {
  ArrowLeft,
  Pencil,
  BriefcaseBusiness,
  ExternalLink,
  Clock,
} from "lucide-react";

import { requireUser } from "@/server/auth/require-user";
import { getApplication } from "@/server/services/application.service";

import { PageContainer } from "@/components/layout/page-container";

import { ApplicationStatusBadge } from "@/features/applications/components/application-status-badge";

import {
  APPLICATION_STATUS_LABELS,
  APPLICATION_SOURCE_LABELS,
  WORK_LOCATION_LABELS,
} from "@/features/applications/application.constants";

interface ApplicationPageProps {
  params: Promise<{ id: string }>;
}

function formatDate(date: Date | null) {
  if (!date) return "Not available";

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "America/New_York",
  }).format(date);
}

async function ApplicationContent({
  params,
}: ApplicationPageProps) {
  const user = await requireUser();
  const { id } = await params;

  const application = await getApplication(user.id, id);

  if (!application) {
    notFound();
  }

  const formatSalary = (value: number | null) =>
    value === null
      ? "Not available"
      : new Intl.NumberFormat("en-US", {
          style: "currency",
          currency: application.currency,
          maximumFractionDigits: 0,
        }).format(value);

  const fields = [
    {
      label: "Minimum salary",
      value: formatSalary(application.salaryMin),
    },
    {
      label: "Maximum salary",
      value: formatSalary(application.salaryMax),
    },
    {
      label: "Target salary",
      value: formatSalary(application.targetSalary),
    },
    {
      label: "Work arrangement",
      value: WORK_LOCATION_LABELS[application.workLocation],
    },
    {
      label: "Location",
      value: application.location || "Not available",
    },
    {
      label: "Employment type",
      value: application.employmentType.replaceAll("_", " "),
    },
    {
      label: "Application source",
      value: APPLICATION_SOURCE_LABELS[application.source],
    },
    {
      label: "Priority",
      value: application.priority.replaceAll("_", " "),
    },
    {
      label: "Applied",
      value: formatDate(application.appliedAt),
    },
  ];

  return (
    <PageContainer>
      <Link
        href="/applications"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        All applications
      </Link>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="flex size-16 shrink-0 items-center justify-center rounded-xl border border-border bg-surface-elevated">
            <BriefcaseBusiness className="size-7 text-brand-accent" />
          </div>

          <div>
            <h1 className="text-3xl font-semibold tracking-tight">
              {application.company.name}
            </h1>

            <p className="mt-1 text-sm text-muted-foreground">
              {application.title}
            </p>

            <div className="mt-3">
              <ApplicationStatusBadge
                status={application.status}
              />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {application.jobUrl &&
            /^https?:\/\//i.test(application.jobUrl) && (
              <a
                href={application.jobUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-border px-4 text-sm font-medium hover:bg-surface-elevated"
              >
                <ExternalLink className="size-4" />
                Job posting
              </a>
            )}

          <Link
            href={`/applications/${id}/edit`}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            <Pencil className="size-4" />
            Edit application
          </Link>
        </div>
      </div>

      <section className="surface-card space-y-5 p-6">
        <h2 className="text-lg font-semibold">
          Application details
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {fields.map((field) => (
            <div
              key={field.label}
              className="rounded-lg border border-border bg-background p-4"
            >
              <p className="text-xs text-muted-foreground">
                {field.label}
              </p>

              <p className="mt-2 text-sm font-medium">
                {field.value}
              </p>
            </div>
          ))}
        </div>
      </section>

      {application.description && (
        <section className="surface-card space-y-4 p-6">
          <h2 className="text-lg font-semibold">
            Job description
          </h2>

          <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
            {application.description}
          </p>
        </section>
      )}

      <section className="surface-card space-y-5 p-6">
        <h2 className="text-lg font-semibold">
          Application timeline
        </h2>

        {application.statusHistory.length === 0 && (
          <p className="text-sm text-muted-foreground">
            No status history available.
          </p>
        )}

        <div className="space-y-5">
          {application.statusHistory.map((event) => (
            <div
              key={event.id}
              className="flex items-start gap-4"
            >
              <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand/10">
                <Clock className="size-4 text-brand-accent" />
              </div>

              <div className="flex-1">
                <p className="text-sm font-medium">
                  {event.previousStatus
                    ? `${APPLICATION_STATUS_LABELS[event.previousStatus]} → `
                    : ""}
                  {APPLICATION_STATUS_LABELS[event.newStatus]}
                </p>

                <p className="mt-1 text-xs text-muted-foreground">
                  {event.reason || "Status updated"}
                </p>

                <p className="mt-1 text-xs text-muted-foreground">
                  {formatDate(event.changedAt)} · {event.source}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="surface-card space-y-4 p-6">
        <h2 className="text-lg font-semibold">
          Notes
        </h2>

        {application.notes.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No notes have been added to this application.
          </p>
        ) : (
          application.notes.map((note) => (
            <div
              key={note.id}
              className="rounded-lg border border-border bg-background p-4"
            >
              <p className="whitespace-pre-wrap text-sm">
                {note.content}
              </p>

              <p className="mt-3 text-xs text-muted-foreground">
                {formatDate(note.createdAt)}
              </p>
            </div>
          ))
        )}
      </section>
    </PageContainer>
  );
}

export default function ApplicationPage(
  props: ApplicationPageProps,
) {
  return (
    <Suspense fallback={null}>
      <ApplicationContent {...props} />
    </Suspense>
  );
}