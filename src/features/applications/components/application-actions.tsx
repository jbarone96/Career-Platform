"use client";

import {
  useState,
  type FormEvent,
} from "react";

import { useRouter } from "next/navigation";

import {
  Archive,
  Loader2,
  MessageSquarePlus,
  Check,
  AlertTriangle,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import type { ApplicationStatus } from "@/generated/prisma/enums";

import {
  updateApplicationStatusAction,
  addApplicationNoteAction,
  archiveApplicationAction,
} from "@/features/applications/application.actions";

import {
  APPLICATION_STATUS_LABELS,
} from "@/features/applications/application.constants";

import {
  ApplicationStatusBadge,
} from "@/features/applications/components/application-status-badge";

interface StatusControlProps {
  applicationId: string;
  currentStatus: ApplicationStatus;
}

export function ApplicationStatusControl({
  applicationId,
  currentStatus,
}: StatusControlProps) {
  const router = useRouter();

  const [selectedStatus, setSelectedStatus] =
    useState<ApplicationStatus>(currentStatus);

  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const hasChanges =
    selectedStatus !== currentStatus;

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (pending || !hasChanges) return;

    setPending(true);
    setError("");

    try {
      const result =
        await updateApplicationStatusAction(
          applicationId,
          {
            status: selectedStatus,
            reason: reason.trim() || undefined,
          },
        );

      if (!result.success) {
        setError(result.message);
        return;
      }

      setReason("");
      router.refresh();
    } catch (error) {
      console.error("Status update failed", error);

      setError(
        "Unable to update status. Please try again.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="surface-card space-y-5 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">
            Application status
          </h2>

          <p className="mt-1 text-sm text-muted-foreground">
            Track your progress through the hiring process.
          </p>
        </div>

        <ApplicationStatusBadge
          status={currentStatus}
        />
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-4"
      >
        <div className="space-y-2">
          <Label htmlFor="quick-status">
            Change status
          </Label>

          <select
            id="quick-status"
            value={selectedStatus}
            disabled={pending}
            onChange={(event) => {
              setSelectedStatus(
                event.target.value as ApplicationStatus,
              );
              setError("");
            }}
            className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none transition-colors focus:border-ring focus:ring-2 focus:ring-ring/20"
          >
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
        </div>

        {hasChanges && (
          <div className="space-y-2">
            <Label htmlFor="status-reason">
              Reason for change (optional)
            </Label>

            <Textarea
              id="status-reason"
              value={reason}
              onChange={(event) =>
                setReason(event.target.value)
              }
              placeholder="e.g. Recruiter scheduled a technical interview"
              maxLength={1000}
              disabled={pending}
              rows={3}
            />

            <p className="text-xs text-muted-foreground">
              This change will be recorded in your
              application timeline.
            </p>
          </div>
        )}

        {error && (
          <p
            role="alert"
            className="text-sm text-danger"
          >
            {error}
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          {hasChanges && (
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => {
                setSelectedStatus(currentStatus);
                setReason("");
                setError("");
              }}
            >
              Cancel
            </Button>
          )}

          <Button
            type="submit"
            disabled={pending || !hasChanges}
            className="gap-2"
          >
            {pending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Check className="size-4" />
            )}

            {pending
              ? "Updating..."
              : "Update status"}
          </Button>
        </div>
      </form>
    </section>
  );
}

interface NoteFormProps {
  applicationId: string;
}

export function ApplicationNoteForm({
  applicationId,
}: NoteFormProps) {
  const router = useRouter();

  const [content, setContent] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (pending || !content.trim()) return;

    setPending(true);
    setError("");

    try {
      const result = await addApplicationNoteAction(
        applicationId,
        {
          content: content.trim(),
        },
      );

      if (!result.success) {
        setError(
          result.errors?.content?.[0] ??
            result.message,
        );

        return;
      }

      setContent("");
      router.refresh();
    } catch (error) {
      console.error("Note creation failed", error);

      setError(
        "Unable to add note. Please try again.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-3"
    >
      <Label htmlFor="application-note">
        Add a note
      </Label>

      <Textarea
        id="application-note"
        value={content}
        onChange={(event) =>
          setContent(event.target.value)
        }
        placeholder="Recruiter details, interview preparation, follow-up plans..."
        rows={4}
        maxLength={10000}
        disabled={pending}
      />

      {error && (
        <p
          role="alert"
          className="text-sm text-danger"
        >
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs text-muted-foreground">
          {content.length.toLocaleString()} / 10,000
        </span>

        <Button
          type="submit"
          disabled={pending || !content.trim()}
          className="gap-2"
        >
          {pending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <MessageSquarePlus className="size-4" />
          )}

          {pending ? "Adding..." : "Add note"}
        </Button>
      </div>
    </form>
  );
}

interface ArchiveControlProps {
  applicationId: string;
  company: string;
  title: string;
}

export function ApplicationArchiveControl({
  applicationId,
  company,
  title,
}: ArchiveControlProps) {
  const router = useRouter();

  const [confirming, setConfirming] =
    useState(false);

  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function handleArchive() {
    if (pending) return;

    setPending(true);
    setError("");

    try {
      const result =
        await archiveApplicationAction(
          applicationId,
        );

      if (!result.success) {
        setError(result.message);
        return;
      }

      router.replace("/applications");
      router.refresh();
    } catch (error) {
      console.error("Application archive failed", error);

      setError(
        "Unable to archive application. Please try again.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="surface-card space-y-4 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold">
            Archive application
          </h2>

          <p className="mt-1 text-sm text-muted-foreground">
            Remove this application from your active
            workspace without deleting its history.
          </p>
        </div>

        {!confirming && (
          <Button
            type="button"
            variant="outline"
            className="gap-2 border-danger/30 text-danger hover:bg-danger/10 hover:text-danger"
            onClick={() => setConfirming(true)}
          >
            <Archive className="size-4" />
            Archive
          </Button>
        )}
      </div>

      {confirming && (
        <div className="space-y-4 rounded-lg border border-danger/30 bg-danger/5 p-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 size-5 shrink-0 text-danger" />

            <div>
              <p className="text-sm font-medium">
                Archive this application?
              </p>

              <p className="mt-2 text-sm text-muted-foreground">
                Your application for {title} at{" "}
                {company} will be removed from the
                active application list. Its notes,
                status history and associated emails
                will be preserved.
              </p>
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="text-sm text-danger"
            >
              {error}
            </p>
          )}

          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => {
                setConfirming(false);
                setError("");
              }}
            >
              Cancel
            </Button>

            <Button
              type="button"
              disabled={pending}
              onClick={handleArchive}
              className="gap-2 bg-danger text-white hover:bg-danger/90"
            >
              {pending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Archive className="size-4" />
              )}

              {pending
                ? "Archiving..."
                : "Confirm archive"}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}