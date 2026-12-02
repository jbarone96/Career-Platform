import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";

import {
  ArrowLeft,
  Pencil,
  BriefcaseBusiness,
  ExternalLink,
  Clock,
  StickyNote,
} from "lucide-react";

import { requireUser } from "@/server/auth/require-user";
import { getApplication } from "@/server/services/application.service";

import { PageContainer } from "@/components/layout/page-container";

import {
  ApplicationStatusBadge,
} from "@/features/applications/components/application-status-badge";

import {
  ApplicationStatusControl,
  ApplicationNoteForm,
  ApplicationArchiveControl,
} from "@/features/applications/components/application-actions";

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

function formatDateTime(date: Date) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/New_York",
  }).format(date);
}

function formatLabel(value: string) {
  return value
    .toLowerCase()
    .split("_")
    .map(
      (word) =>
        word.charAt(0).toUpperCase() +
        word.slice(1),
    )
    .join(" ");
}

function ApplicationDetailSkeleton() {
  return (
    <PageContainer>
      <div className="animate-pulse space-y-6">
        <div className="h-4 w-32 rounded bg-surface-elevated" />

        <div className="flex items-center gap-4">
          <div className="size-16 rounded-xl bg-surface-elevated" />

          <div className="space-y-3">
            <div className="h-8 w-48 rounded bg-surface-elevated" />
            <div className="h-4 w-64 max-w-full rounded bg-surface-elevated" />
          </div>
        </div>

        <div className="grid gap-6 xl:grid-cols-3">
          <div className="space-y-6 xl:col-span-2">
            <div className="surface-card h-72" />
            <div className="surface-card h-48" />
          </div>

          <div className="space-y-6">
            <div className="surface-card h-52" />
            <div className="surface-card h-48" />
          </div>
        </div>
      </div>
    </PageContainer>
  );
}

async function ApplicationContent({
  params,
}: ApplicationPageProps) {
  const user = await requireUser();
  const { id } = await params;

  const application = await getApplication(
    user.id,
    id,
  );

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
      value:
        WORK_LOCATION_LABELS[
          application.workLocation
        ],
    },
    {
      label: "Location",
      value:
        application.location || "Not available",
    },
    {
      label: "Employment type",
      value: formatLabel(
        application.employmentType,
      ),
    },
    {
      label: "Application source",
      value:
        APPLICATION_SOURCE_LABELS[
          application.source
        ],
    },
    {
      label: "Priority",
      value: formatLabel(application.priority),
    },
    {
      label: "Experience level",
      value: formatLabel(
        application.experienceLevel,
      ),
    },
    {
      label: "Applied",
      value: formatDate(application.appliedAt),
    },
    {
      label: "Requisition ID",
      value:
        application.requisitionId ||
        "Not available",
    },
    {
      label: "Resume version",
      value:
        application.resumeVersion ||
        "Not available",
    },
    {
      label: "Cover letter",
      value: application.coverLetterUsed
        ? "Included"
        : "Not recorded",
    },
    {
      label: "Last activity",
      value: formatDate(
        application.lastActivityAt,
      ),
    },
  ];

  const milestones = [
    {
      label: "Application submitted",
      date: application.appliedAt,
    },
    {
      label: "First response",
      date: application.firstResponseAt,
    },
    {
      label: "First interview milestone",
      date: application.firstInterviewAt,
    },
    {
      label: "Offer received",
      date: application.offerReceivedAt,
    },
    {
      label: "Offer accepted",
      date: application.acceptedAt,
    },
    {
      label: "Rejected",
      date: application.rejectedAt,
    },
    {
      label: "Withdrawn",
      date: application.withdrawnAt,
    },
  ].filter((milestone) => milestone.date !== null);

  return (
    <PageContainer>
      <Link
        href="/applications"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        All applications
      </Link>

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <div className="flex size-16 shrink-0 items-center justify-center rounded-xl border border-border bg-surface-elevated">
            <BriefcaseBusiness className="size-7 text-brand-accent" />
          </div>

          <div className="min-w-0">
            <h1 className="break-words text-3xl font-semibold tracking-tight">
              {application.company.name}
            </h1>

            <p className="mt-1 break-words text-sm text-muted-foreground">
              {application.title}
            </p>

            <div className="mt-3">
              <ApplicationStatusBadge
                status={application.status}
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {application.jobUrl &&
            /^https?:\/\//i.test(
              application.jobUrl,
            ) && (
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

      {/* Main content */}
      <div className="grid items-start gap-6 xl:grid-cols-3">
        <div className="min-w-0 space-y-6 xl:col-span-2">
          {/* Application information */}
          <section className="surface-card space-y-5 p-6">
            <h2 className="text-lg font-semibold">
              Application details
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {fields.map((field) => (
                <div
                  key={field.label}
                  className="min-w-0 rounded-lg border border-border bg-background p-4"
                >
                  <p className="text-xs text-muted-foreground">
                    {field.label}
                  </p>

                  <p className="mt-2 break-words text-sm font-medium">
                    {field.value}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Job description */}
          {application.description && (
            <section className="surface-card space-y-4 p-6">
              <h2 className="text-lg font-semibold">
                Job description
              </h2>

              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-muted-foreground">
                {application.description}
              </p>
            </section>
          )}

          {/* Notes */}
          <section className="surface-card space-y-5 p-6">
            <div className="flex items-center gap-2">
              <StickyNote className="size-5 text-brand-accent" />

              <h2 className="text-lg font-semibold">
                Notes
              </h2>

              <span className="text-xs text-muted-foreground">
                ({application.notes.length})
              </span>
            </div>

            <ApplicationNoteForm
              applicationId={application.id}
            />

            <div className="border-t border-border pt-5">
              {application.notes.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No notes have been added to this
                  application.
                </p>
              ) : (
                <div className="space-y-3">
                  {application.notes.map((note) => (
                    <div
                      key={note.id}
                      className="rounded-lg border border-border bg-background p-4"
                    >
                      <p className="whitespace-pre-wrap break-words text-sm">
                        {note.content}
                      </p>

                      <p className="mt-3 text-xs text-muted-foreground">
                        {formatDateTime(
                          note.createdAt,
                        )}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Status and timeline */}
        <div className="min-w-0 space-y-6">
          <ApplicationStatusControl
            key={`${application.id}-${application.status}`}
            applicationId={application.id}
            currentStatus={application.status}
          />

          {/* Milestones */}
          <section className="surface-card space-y-5 p-6">
            <h2 className="text-base font-semibold">
              Key milestones
            </h2>

            {milestones.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No milestones recorded yet.
              </p>
            ) : (
              <div className="space-y-4">
                {milestones.map((milestone) => (
                  <div
                    key={milestone.label}
                    className="flex flex-wrap items-center justify-between gap-2"
                  >
                    <span className="text-sm text-muted-foreground">
                      {milestone.label}
                    </span>

                    <span className="text-sm font-medium">
                      {formatDate(milestone.date)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Timeline */}
          <section className="surface-card space-y-5 p-6">
            <div className="flex items-center gap-2">
              <Clock className="size-5 text-brand-accent" />

              <h2 className="text-base font-semibold">
                Application timeline
              </h2>
            </div>

            {application.statusHistory.length ===
              0 && (
              <p className="text-sm text-muted-foreground">
                No status history available.
              </p>
            )}

            <div className="space-y-5">
              {application.statusHistory.map(
                (event, index) => (
                  <div
                    key={event.id}
                    className="relative flex items-start gap-3"
                  >
                    {index <
                      application.statusHistory
                        .length -
                        1 && (
                      <div className="absolute bottom-[-20px] left-[15px] top-8 w-px bg-border" />
                    )}

                    <div className="relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full border border-border bg-surface-elevated">
                      <Clock className="size-3.5 text-brand-accent" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <ApplicationStatusBadge
                        status={event.newStatus}
                      />

                      {event.previousStatus && (
                        <p className="mt-2 text-xs text-muted-foreground">
                          Previously{" "}
                          {
                            APPLICATION_STATUS_LABELS[
                              event.previousStatus
                            ]
                          }
                        </p>
                      )}

                      <p className="mt-2 break-words text-sm">
                        {event.reason ||
                          "Status updated"}
                      </p>

                      <p className="mt-2 text-xs text-muted-foreground">
                        {formatDateTime(
                          event.changedAt,
                        )}
                      </p>

                      <p className="mt-1 text-xs text-muted-foreground">
                        {formatLabel(event.source)}
                      </p>
                    </div>
                  </div>
                ),
              )}
            </div>
          </section>
        </div>
      </div>

      {/* Archive */}
      <ApplicationArchiveControl
        applicationId={application.id}
        company={application.company.name}
        title={application.title}
      />
    </PageContainer>
  );
}

export default function ApplicationPage(
  props: ApplicationPageProps,
) {
  return (
    <Suspense
      fallback={<ApplicationDetailSkeleton />}
    >
      <ApplicationContent {...props} />
    </Suspense>
  );
}