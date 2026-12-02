"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

import {
  Mail,
  Check,
  ShieldCheck,
  Link2,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  ArrowUpRight,
} from "lucide-react";

interface GmailIntegration {
  id: string;
  email: string;
  status: string;
  lastSyncedAt: string | null;
}

interface GmailIntegrationCardProps {
  integrations: GmailIntegration[];
}

interface SyncResult {
  success: boolean;
  mode: string;
  matchedMessages: number;
  createdApplications: number;
  matchedApplications: number;
  needsReview: number;
  ignored: number;
  duplicates: number;
  failed: number;
  hasMore: boolean;
  lookbackDays: number;
}

const features = [
  "Automatically import job applications",
  "Detect application confirmations",
  "Detect recruiter responses and interviews",
  "Detect rejections and offers",
  "Keep your career analytics up to date",
];

export function GmailIntegrationCard({
  integrations,
}: GmailIntegrationCardProps) {
  const router = useRouter();

  const [syncingId, setSyncingId] = useState<string | null>(
    null,
  );

  const [results, setResults] = useState<
    Record<string, SyncResult>
  >({});

  const [errors, setErrors] = useState<
    Record<string, string>
  >({});

  const activeIntegrations = integrations.filter(
    (integration) => integration.status === "ACTIVE",
  );

  const connected = activeIntegrations.length > 0;

  async function handleSync(integrationId: string) {
    if (syncingId) return;

    setSyncingId(integrationId);

    setErrors((previous) => ({
      ...previous,
      [integrationId]: "",
    }));

    setResults((previous) => {
      const next = { ...previous };
      delete next[integrationId];
      return next;
    });

    try {
      const response = await fetch(
        "/api/integrations/gmail/sync",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            integrationId,
          }),
        },
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          "Unable to synchronize Gmail. Please try again.",
        );
      }

      setResults((previous) => ({
        ...previous,
        [integrationId]: data,
      }));

      router.refresh();
    } catch (error) {
      setErrors((previous) => ({
        ...previous,
        [integrationId]:
          error instanceof Error
            ? error.message
            : "An unexpected synchronization error occurred.",
      }));
    } finally {
      setSyncingId(null);
    }
  }

  function formatLastSynced(value: string | null) {
    if (!value) {
      return "Waiting for initial synchronization";
    }

    const date = new Date(value);

    return `Last synced ${date.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    })}`;
  }

  return (
    <section className="surface-card space-y-6 p-6">
      <div className="flex items-start gap-4">
        <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-brand/10">
          <Mail className="size-6 text-brand-accent" />
        </div>

        <div className="flex-1">
          <h2 className="text-lg font-semibold">
            Gmail
          </h2>

          <p className="mt-1 text-sm text-muted-foreground">
            Automatically import and track your job
            applications through email.
          </p>
        </div>

        <span
          className={`rounded-full px-3 py-1 text-xs font-medium ${
            connected
              ? "bg-success/10 text-success"
              : "bg-surface-elevated text-muted-foreground"
          }`}
        >
          {connected ? "Connected" : "Not connected"}
        </span>
      </div>

      <div className="border-t border-border" />

      <div className="space-y-3">
        {features.map((feature) => (
          <div
            key={feature}
            className="flex items-center gap-3 text-sm"
          >
            <Check className="size-4 shrink-0 text-success" />
            <span>{feature}</span>
          </div>
        ))}
      </div>

      <div className="flex items-start gap-3 rounded-lg border border-border bg-background p-4">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-brand-accent" />

        <div>
          <p className="text-sm font-medium">
            Read-only access
          </p>

          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            This platform cannot send, modify, or delete
            your emails. Your authorization credentials
            are encrypted before being stored.
          </p>
        </div>
      </div>

      {connected && (
        <div className="space-y-3">
          {activeIntegrations.map((integration) => {
            const syncing = syncingId === integration.id;
            const result = results[integration.id];
            const error = errors[integration.id];

            const incomplete =
              result &&
              (result.failed > 0 || result.hasMore);

            return (
              <div
                key={integration.id}
                className="space-y-4 rounded-lg border border-border p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {integration.email}
                    </p>

                    <p className="mt-1 text-xs text-muted-foreground">
                      {formatLastSynced(
                        integration.lastSyncedAt,
                      )}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={syncingId !== null}
                    onClick={() =>
                      handleSync(integration.id)
                    }
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`size-3.5 ${
                        syncing ? "animate-spin" : ""
                      }`}
                    />

                    {syncing ? "Syncing..." : "Sync now"}
                  </button>
                </div>

                {syncing && (
                  <div
                    role="status"
                    className="rounded-lg border border-brand/20 bg-brand/5 p-4"
                  >
                    <div className="flex items-center gap-3">
                      <RefreshCw className="size-4 animate-spin text-brand-accent" />

                      <div>
                        <p className="text-sm font-medium">
                          Synchronizing your inbox
                        </p>

                        <p className="mt-1 text-xs text-muted-foreground">
                          Finding applications and processing
                          career-related emails.
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-surface-elevated">
                      <div className="h-full w-1/3 animate-pulse rounded-full bg-primary" />
                    </div>
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-3 rounded-lg border border-danger/30 bg-danger/10 p-4"
                  >
                    <AlertCircle className="mt-0.5 size-4 shrink-0 text-danger" />

                    <p className="text-sm text-danger">
                      {error}
                    </p>
                  </div>
                )}

                {result && !syncing && (
                  <div
                    role="status"
                    className="space-y-4"
                  >
                    <div
                      className={`flex items-center gap-2 rounded-lg border p-3 text-sm ${
                        incomplete
                          ? "border-warning/30 bg-warning/10 text-warning"
                          : "border-success/30 bg-success/10 text-success"
                      }`}
                    >
                      {incomplete ? (
                        <AlertCircle className="size-4 shrink-0" />
                      ) : (
                        <CheckCircle2 className="size-4 shrink-0" />
                      )}

                      {incomplete
                        ? "Synchronization partially completed."
                        : "Synchronization completed successfully."}
                    </div>

                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      {[
                        {
                          label: "Imported",
                          value: result.createdApplications,
                          color: "text-success",
                        },
                        {
                          label: "Needs review",
                          value: result.needsReview,
                          color: "text-warning",
                        },
                        {
                          label: "Emails scanned",
                          value: result.matchedMessages,
                          color: "text-brand-accent",
                        },
                        {
                          label: "Matched",
                          value: result.matchedApplications,
                          color: "text-foreground",
                        },
                        {
                          label: "Already processed",
                          value: result.duplicates,
                          color: "text-muted-foreground",
                        },
                        {
                          label: "Ignored",
                          value: result.ignored,
                          color: "text-muted-foreground",
                        },
                      ].map((stat) => (
                        <div
                          key={stat.label}
                          className="rounded-lg border border-border bg-background p-3"
                        >
                          <p
                            className={`text-2xl font-semibold tabular-nums ${stat.color}`}
                          >
                            {stat.value}
                          </p>

                          <p className="mt-1 text-xs text-muted-foreground">
                            {stat.label}
                          </p>
                        </div>
                      ))}
                    </div>

                    {result.failed > 0 && (
                      <p className="text-xs text-danger">
                        {result.failed} emails failed to
                        process. Try synchronizing again.
                      </p>
                    )}

                    {result.hasMore && (
                      <p className="text-xs text-warning">
                        Additional emails remain outside
                        this synchronization batch.
                      </p>
                    )}

                    {result.createdApplications === 0 &&
                      result.needsReview === 0 &&
                      result.matchedApplications === 0 &&
                      result.failed === 0 &&
                      !result.hasMore && (
                        <p className="text-xs text-muted-foreground">
                          No new applications or updates
                          were found.
                        </p>
                      )}

                    <div className="flex flex-wrap items-center gap-4 border-t border-border pt-4">
                      <Link
                        href="/dashboard"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-accent hover:underline"
                      >
                        View dashboard
                        <ArrowUpRight className="size-3.5" />
                      </Link>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <a
        href="/api/integrations/gmail/connect"
        className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
      >
        <Link2 className="size-4" />

        {connected
          ? "Connect another account"
          : "Connect Gmail"}
      </a>
    </section>
  );
}