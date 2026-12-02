"use client";

import {
  useState,
  type FormEvent,
} from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import {
  Mail,
  Inbox,
  CheckCircle2,
  Clock,
  XCircle,
  Loader2,
  Check,
  Link2,
  Plus,
  AlertTriangle,
  ExternalLink,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import {
  APPLICATION_STATUS_LABELS,
} from "@/features/applications/application.constants";

import {
  approveEmailReviewAction,
  dismissEmailReviewAction,
} from "@/features/inbox/inbox.actions";

import type {
  ApplicationStatus,
} from "@/generated/prisma/enums";

import type {
  EmailReviewItem,
  EmailReviewQueueData,
  InboxApplicationOption,
} from "@/features/inbox/inbox.types";

const SELECT_CLASS =
  "h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none transition-colors focus:border-ring focus:ring-2 focus:ring-ring/20";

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

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/New_York",
  }).format(new Date(value));
}

function formatShortDate(value: string | null) {
  if (!value) return "No application date";

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "America/New_York",
  }).format(new Date(value));
}

function normalize(value: string) {
  return value
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

function ConfidenceIndicator({
  confidence,
}: {
  confidence: number | null;
}) {
  if (confidence === null) {
    return (
      <span className="text-xs text-muted-foreground">
        Unknown confidence
      </span>
    );
  }

  const percentage = Math.round(
    Math.max(0, Math.min(1, confidence)) * 100,
  );

  const color =
    percentage >= 90
      ? "text-success"
      : percentage >= 70
        ? "text-warning"
        : "text-danger";

  return (
    <span
      className={`text-sm font-semibold tabular-nums ${color}`}
    >
      {percentage}% confidence
    </span>
  );
}

interface ReviewCardProps {
  item: EmailReviewItem;
  applications: InboxApplicationOption[];
  onResolved: () => void;
}

function EmailReviewCard({
  item,
  applications,
  onResolved,
}: ReviewCardProps) {
  const canCreate =
    item.classification ===
    "APPLICATION_CONFIRMATION";

  const exactMatches = applications.filter(
    (application) =>
      normalize(application.company) ===
        normalize(item.suggestedCompany ?? "") &&
      normalize(application.title) ===
        normalize(item.suggestedTitle ?? ""),
  );

  const suggestedApplication =
    applications.find(
      (application) =>
        application.id === item.applicationId,
    ) ??
    (exactMatches.length === 1
      ? exactMatches[0]
      : undefined);

  const [mode, setMode] = useState<
    "CREATE" | "LINK"
  >(
    canCreate && !suggestedApplication
      ? "CREATE"
      : "LINK",
  );

  const [company, setCompany] = useState(
    item.suggestedCompany ?? "",
  );

  const [title, setTitle] = useState(
    item.suggestedTitle ?? "",
  );

  const [applicationId, setApplicationId] =
    useState(suggestedApplication?.id ?? "");

  const [status, setStatus] = useState<
    ApplicationStatus | ""
  >("");

  const [pending, setPending] = useState<
    "APPROVE" | "DISMISS" | null
  >(null);

  const [confirmDismiss, setConfirmDismiss] =
    useState(false);

  const [error, setError] = useState("");

  const selectedApplication = applications.find(
    (application) =>
      application.id === applicationId,
  );

  const valid =
    mode === "CREATE"
      ? Boolean(
          canCreate &&
          company.trim() &&
          title.trim(),
        )
      : Boolean(selectedApplication);

  async function handleApprove(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (pending || !valid) return;

    setPending("APPROVE");
    setError("");

    try {
      const result =
        await approveEmailReviewAction(
          item.id,
          mode === "CREATE"
            ? {
                mode: "CREATE",
                company: company.trim(),
                title: title.trim(),
              }
            : {
                mode: "LINK",
                applicationId,
                status: status || undefined,
              },
        );

      if (!result.success) {
        setError(result.message);
        return;
      }

      onResolved();
    } catch (error) {
      console.error(
        "Review approval failed",
        error,
      );

      setError(
        "Unable to approve this email. Please try again.",
      );
    } finally {
      setPending(null);
    }
  }

  async function handleDismiss() {
    if (pending) return;

    setPending("DISMISS");
    setError("");

    try {
      const result =
        await dismissEmailReviewAction(item.id);

      if (!result.success) {
        setError(result.message);
        return;
      }

      onResolved();
    } catch (error) {
      console.error(
        "Review dismissal failed",
        error,
      );

      setError(
        "Unable to dismiss this email. Please try again.",
      );
    } finally {
      setPending(null);
    }
  }

  return (
    <article className="surface-card overflow-hidden">
      {/* Email header */}
      <div className="space-y-4 border-b border-border p-5">
        <div className="flex items-start gap-3">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand/10">
            <Mail className="size-5 text-brand-accent" />
          </div>

          <div className="min-w-0 flex-1">
            <h2 className="break-words text-sm font-semibold">
              {item.subject || "(No subject)"}
            </h2>

            <p className="mt-1 break-all text-xs text-muted-foreground">
              {item.senderName ||
                item.senderEmail ||
                "Unknown sender"}

              {item.senderName &&
                item.senderEmail &&
                ` · ${item.senderEmail}`}
            </p>

            <p className="mt-1 text-xs text-muted-foreground">
              {formatDate(item.receivedAt)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="rounded-md bg-brand/10 px-2.5 py-1 text-xs font-medium text-brand-accent">
            {item.classification
              ? formatLabel(item.classification)
              : "Unclassified"}
          </span>

          <ConfidenceIndicator
            confidence={item.confidence}
          />
        </div>

        {item.snippet && (
          <p className="rounded-lg bg-background p-3 text-xs leading-relaxed text-muted-foreground">
            {item.snippet}
          </p>
        )}

        {item.reason && (
          <div className="flex items-start gap-2 rounded-lg border border-warning/20 bg-warning/5 p-3">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />

            <p className="text-xs leading-relaxed text-muted-foreground">
              {item.reason}
            </p>
          </div>
        )}
      </div>

      {/* Review form */}
      <form
        onSubmit={handleApprove}
        className="space-y-5 p-5"
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-border bg-background p-3">
            <p className="text-xs text-muted-foreground">
              Extracted company
            </p>

            <p className="mt-1 break-words text-sm font-medium">
              {item.suggestedCompany ||
                "Not detected"}
            </p>
          </div>

          <div className="rounded-lg border border-border bg-background p-3">
            <p className="text-xs text-muted-foreground">
              Extracted job title
            </p>

            <p className="mt-1 break-words text-sm font-medium">
              {item.suggestedTitle ||
                "Not detected"}
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <Label>Resolve email</Label>

          <div className="grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              disabled={
                Boolean(pending) || !canCreate
              }
              onClick={() => {
                setMode("CREATE");
                setError("");
              }}
              className={`flex items-center gap-2 rounded-lg border p-3 text-left text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                mode === "CREATE"
                  ? "border-brand bg-brand/10 text-brand-accent"
                  : "border-border bg-background text-muted-foreground hover:text-foreground"
              }`}
            >
              <Plus className="size-4 shrink-0" />
              Create application
            </button>

            <button
              type="button"
              disabled={Boolean(pending)}
              onClick={() => {
                setMode("LINK");
                setError("");
              }}
              className={`flex items-center gap-2 rounded-lg border p-3 text-left text-xs font-medium transition-colors ${
                mode === "LINK"
                  ? "border-brand bg-brand/10 text-brand-accent"
                  : "border-border bg-background text-muted-foreground hover:text-foreground"
              }`}
            >
              <Link2 className="size-4 shrink-0" />
              Link existing application
            </button>
          </div>

          {!canCreate && (
            <p className="text-xs text-muted-foreground">
              This email is not classified as an
              application confirmation. Link it to
              an existing application or dismiss it.
            </p>
          )}
        </div>

        {mode === "CREATE" ? (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor={`${item.id}-company`}>
                Company
              </Label>

              <Input
                id={`${item.id}-company`}
                value={company}
                onChange={(event) =>
                  setCompany(event.target.value)
                }
                placeholder="Enter company name"
                maxLength={200}
                required
                disabled={Boolean(pending)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor={`${item.id}-title`}>
                Job title
              </Label>

              <Input
                id={`${item.id}-title`}
                value={title}
                onChange={(event) =>
                  setTitle(event.target.value)
                }
                placeholder="Enter job title"
                maxLength={200}
                required
                disabled={Boolean(pending)}
              />
            </div>

            <div className="rounded-lg border border-border bg-background p-3">
              <p className="text-xs text-muted-foreground">
                Initial application status
              </p>

              <p className="mt-1 text-sm font-medium text-brand-accent">
                Applied
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label
                htmlFor={`${item.id}-application`}
              >
                Existing application
              </Label>

              <select
                id={`${item.id}-application`}
                value={applicationId}
                onChange={(event) => {
                  setApplicationId(
                    event.target.value,
                  );
                  setStatus("");
                  setError("");
                }}
                disabled={Boolean(pending)}
                required
                className={SELECT_CLASS}
              >
                <option value="">
                  Select an application
                </option>

                {applications.map(
                  (application) => (
                    <option
                      key={application.id}
                      value={application.id}
                    >
                      {application.company}
                      {" — "}
                      {application.title}
                      {" — "}
                      {formatShortDate(
                        application.appliedAt,
                      )}
                    </option>
                  ),
                )}
              </select>
            </div>

            {selectedApplication && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-background p-3">
                <div>
                  <p className="text-xs text-muted-foreground">
                    Current status
                  </p>

                  <p className="mt-1 text-sm font-medium">
                    {
                      APPLICATION_STATUS_LABELS[
                        selectedApplication.status
                      ]
                    }
                  </p>
                </div>

                <Link
                  href={`/applications/${selectedApplication.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-brand-accent hover:underline"
                >
                  View application
                  <ExternalLink className="size-3" />
                </Link>
              </div>
            )}

            <div className="space-y-2">
              <Label
                htmlFor={`${item.id}-status`}
              >
                Application status update
              </Label>

              <select
                id={`${item.id}-status`}
                value={status}
                onChange={(event) =>
                  setStatus(
                    event.target.value as
                      | ApplicationStatus
                      | "",
                  )
                }
                disabled={
                  Boolean(pending) ||
                  !selectedApplication
                }
                className={SELECT_CLASS}
              >
                <option value="">
                  Keep current status
                </option>

                {Object.entries(
                  APPLICATION_STATUS_LABELS,
                ).map(([value, label]) => (
                  <option
                    key={value}
                    value={value}
                  >
                    {label}
                  </option>
                ))}
              </select>

              {item.suggestedStatus && (
                <p className="text-xs text-muted-foreground">
                  Suggested by classifier:{" "}
                  <span className="font-medium text-brand-accent">
                    {
                      APPLICATION_STATUS_LABELS[
                        item.suggestedStatus
                      ]
                    }
                  </span>
                </p>
              )}
            </div>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-danger/20 bg-danger/5 p-3 text-xs leading-relaxed text-danger"
          >
            {error}
          </div>
        )}

        {confirmDismiss ? (
          <div className="space-y-3 rounded-lg border border-danger/20 bg-danger/5 p-3">
            <p className="text-sm font-medium">
              Dismiss this email?
            </p>

            <p className="text-xs text-muted-foreground">
              This removes it from the review
              queue without creating or changing
              an application.
            </p>

            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={Boolean(pending)}
                onClick={() =>
                  setConfirmDismiss(false)
                }
              >
                Cancel
              </Button>

              <Button
                type="button"
                disabled={Boolean(pending)}
                onClick={handleDismiss}
                className="gap-2 bg-danger text-white hover:bg-danger/90"
              >
                {pending === "DISMISS" && (
                  <Loader2 className="size-4 animate-spin" />
                )}

                Confirm dismissal
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
            <Button
              type="button"
              variant="outline"
              disabled={Boolean(pending)}
              onClick={() => {
                setConfirmDismiss(true);
                setError("");
              }}
            >
              Dismiss
            </Button>

            <Button
              type="submit"
              disabled={
                Boolean(pending) || !valid
              }
              className="gap-2"
            >
              {pending === "APPROVE" ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Check className="size-4" />
              )}

              {pending === "APPROVE"
                ? "Approving..."
                : mode === "CREATE"
                  ? "Approve & import"
                  : "Approve & link"}
            </Button>
          </div>
        )}
      </form>
    </article>
  );
}

export function EmailReviewQueue({
  data,
}: {
  data: EmailReviewQueueData;
}) {
  const router = useRouter();

  const [search, setSearch] = useState("");

  const [resolvedIds, setResolvedIds] =
    useState<string[]>([]);

  const remainingItems = data.items.filter(
    (item) => !resolvedIds.includes(item.id),
  );

  const query = search.trim().toLowerCase();

  const visibleItems = remainingItems.filter(
    (item) =>
      !query ||
      [
        item.subject,
        item.senderName,
        item.senderEmail,
        item.suggestedCompany,
        item.suggestedTitle,
        item.classification,
      ].some((value) =>
        value?.toLowerCase().includes(query),
      ),
  );

  const metrics = [
    {
      label: "Pending review",
      value: remainingItems.length,
      icon: Clock,
      color: "text-warning",
      background: "bg-warning/10",
    },
    {
      label: "Approved",
      value: data.counts.approved,
      icon: CheckCircle2,
      color: "text-success",
      background: "bg-success/10",
    },
    {
      label: "Dismissed",
      value: data.counts.dismissed,
      icon: XCircle,
      color: "text-muted-foreground",
      background: "bg-surface-elevated",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Metrics */}
      <div className="grid gap-4 sm:grid-cols-3">
        {metrics.map((metric) => (
          <div
            key={metric.label}
            className="surface-card flex items-center gap-4 p-5"
          >
            <div
              className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${metric.background}`}
            >
              <metric.icon
                className={`size-5 ${metric.color}`}
              />
            </div>

            <div>
              <p className="text-xs text-muted-foreground">
                {metric.label}
              </p>

              <p className="mt-1 text-2xl font-semibold tabular-nums">
                {metric.value.toLocaleString()}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Queue */}
      {remainingItems.length === 0 ? (
        <div className="surface-card flex min-h-[320px] flex-col items-center justify-center gap-4 p-8 text-center">
          <div className="flex size-16 items-center justify-center rounded-2xl bg-success/10">
            <CheckCircle2 className="size-8 text-success" />
          </div>

          <h2 className="text-lg font-semibold">
            You&apos;re all caught up
          </h2>

          <p className="max-w-sm text-sm text-muted-foreground">
            No emails require review. New
            uncertain application emails will
            appear here after Gmail synchronization.
          </p>

          <Link
            href="/settings/integrations"
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            <Mail className="size-4" />
            Manage Gmail integration
          </Link>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">
                Pending emails
              </h2>

              <p className="mt-1 text-xs text-muted-foreground">
                Showing {visibleItems.length} of{" "}
                {remainingItems.length} emails
              </p>
            </div>

            <div className="w-full sm:w-72">
              <Input
                value={search}
                onChange={(event) =>
                  setSearch(event.target.value)
                }
                placeholder="Search review queue..."
                aria-label="Search review queue"
              />
            </div>
          </div>

          {visibleItems.length === 0 ? (
            <div className="surface-card flex min-h-[180px] flex-col items-center justify-center gap-3 p-6">
              <Inbox className="size-7 text-muted-foreground" />

              <p className="text-sm text-muted-foreground">
                No emails match your search.
              </p>

              <Button
                variant="outline"
                onClick={() => setSearch("")}
              >
                Clear search
              </Button>
            </div>
          ) : (
            <div className="grid items-start gap-5 xl:grid-cols-2">
              {visibleItems.map((item) => (
                <EmailReviewCard
                  key={item.id}
                  item={item}
                  applications={data.applications}
                  onResolved={() => {
                    setResolvedIds((previous) => [
                      ...previous,
                      item.id,
                    ]);

                    router.refresh();
                  }}
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}