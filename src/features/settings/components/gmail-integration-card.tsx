"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import Link from "next/link";

import {
  AlertCircle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Database,
  History,
  Link2,
  Mail,
  RefreshCw,
  ShieldCheck,
  Unplug,
  Wifi,
  WifiOff,
} from "lucide-react";

import type {
  GmailIntegrationStatus,
  GmailIntegrationStatusResponse,
  GmailSyncHistoryEntry,
} from "@/server/integrations/gmail/gmail.status";

interface GmailIntegrationCardProps {
  initialStatus: GmailIntegrationStatusResponse;
}

interface SyncResult {
  success: boolean;
  status: string;
  syncMode: string;
  matchedMessages: number;
  createdApplications: number;
  matchedApplications: number;
  needsReview: number;
  ignored: number;
  duplicates: number;
  failed: number;
  hasMore: boolean;
}

type AccountAction =
  | "sync"
  | "preferences"
  | "disconnect";

const features = [
  "Automatically import job applications",
  "Detect application confirmations",
  "Track recruiter responses and interviews",
  "Detect rejections and offers",
  "Keep your career analytics up to date",
];

const POLL_INTERVAL_MS = 15000;
const ACTIVE_POLL_INTERVAL_MS = 5000;

const secondaryButtonClass =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-border px-3 py-2 text-xs font-medium transition-colors hover:bg-surface-elevated disabled:cursor-not-allowed disabled:opacity-50";

const primaryButtonClass =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50";

function formatDate(
  value: string | null,
  fallback = "Not yet available",
) {
  if (!value) return fallback;

  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    return fallback;
  }

  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/New_York",
  });
}

function formatDuration(
  durationMs: number | null,
) {
  if (durationMs === null) return "—";

  const seconds = Math.max(
    0,
    Math.round(durationMs / 1000),
  );

  if (seconds < 60) {
    return `${seconds}s`;
  }

  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

function formatLabel(value: string) {
  return value
    .toLowerCase()
    .split("_")
    .map(
      (part) =>
        part.charAt(0).toUpperCase() +
        part.slice(1),
    )
    .join(" ");
}

function getErrorDescription(
  code: string | null,
) {
  switch (code) {
    case "AUTHORIZATION_FAILED":
      return "Gmail authorization needs attention. Reconnect your account.";

    case "GMAIL_RATE_LIMITED":
      return "Gmail temporarily limited requests. Synchronization will retry when eligible.";

    case "GMAIL_REQUEST_FAILED":
      return "A temporary Gmail request failed.";

    case "INVALID_HISTORY_CURSOR":
      return "The previous Gmail history checkpoint expired.";

    case "MESSAGE_PROCESSING_FAILED":
      return "Some messages could not be processed. Unfinished progress is preserved.";

    case "LEASE_EXPIRED":
      return "The previous synchronization was interrupted.";

    case "LEASE_LOST":
      return "The synchronization session was interrupted or replaced.";

    case "ACCOUNT_DISCONNECTED":
      return "The account was disconnected during synchronization.";

    case "ACCOUNT_RECONNECTED":
      return "The account was reconnected during synchronization.";

    case "AUTO_SYNC_DISABLED":
      return "Automatic synchronization was disabled.";

    default:
      return code
        ? "Synchronization encountered an issue."
        : null;
  }
}

function getStatusClass(status: string) {
  switch (status) {
    case "ACTIVE":
    case "COMPLETED":
      return "bg-success/10 text-success";

    case "RUNNING":
      return "bg-brand/10 text-brand-accent";

    case "PARTIAL":
      return "bg-warning/10 text-warning";

    case "FAILED":
    case "ERROR":
      return "bg-danger/10 text-danger";

    default:
      return "bg-surface-elevated text-muted-foreground";
  }
}

function StatusBadge({
  status,
  label,
}: {
  status: string;
  label?: string;
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${getStatusClass(status)}`}
    >
      {status === "RUNNING" && (
        <RefreshCw className="size-3 animate-spin" />
      )}

      {label ?? formatLabel(status)}
    </span>
  );
}

function Metric({
  label,
  value,
  className = "",
}: {
  label: string;
  value: string | number;
  className?: string;
}) {
  return (
    <div className="min-w-0 rounded-lg border border-border bg-background p-3">
      <p className="text-xs text-muted-foreground">
        {label}
      </p>

      <p
        className={`mt-2 break-words text-sm font-semibold tabular-nums ${className}`}
      >
        {value}
      </p>
    </div>
  );
}

function ResultMetrics({
  result,
}: {
  result: Pick<
    SyncResult,
    | "matchedMessages"
    | "createdApplications"
    | "matchedApplications"
    | "needsReview"
    | "ignored"
    | "duplicates"
    | "failed"
  >;
}) {
  const metrics = [
    {
      label: "Discovered",
      value: result.matchedMessages,
      color: "text-brand-accent",
    },
    {
      label: "Imported",
      value: result.createdApplications,
      color: "text-success",
    },
    {
      label: "Matched",
      value: result.matchedApplications,
      color: "text-foreground",
    },
    {
      label: "Needs review",
      value: result.needsReview,
      color: "text-warning",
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
    {
      label: "Failed",
      value: result.failed,
      color:
        result.failed > 0
          ? "text-danger"
          : "text-muted-foreground",
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {metrics.map((metric) => (
        <div
          key={metric.label}
          className="rounded-lg border border-border bg-background p-3"
        >
          <p
            className={`text-xl font-semibold tabular-nums ${metric.color}`}
          >
            {metric.value}
          </p>

          <p className="mt-1 text-xs text-muted-foreground">
            {metric.label}
          </p>
        </div>
      ))}
    </div>
  );
}

function SyncHistory({
  history,
}: {
  history: GmailSyncHistoryEntry[];
}) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <History className="size-4 text-muted-foreground" />

          <h3 className="text-sm font-semibold">
            Synchronization history
          </h3>
        </div>

        <span className="text-xs text-muted-foreground">
          Latest {history.length} runs
        </span>
      </div>

      {history.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border p-5 text-center">
          <Clock3 className="mx-auto mb-2 size-5 text-muted-foreground" />

          <p className="text-sm font-medium">
            No synchronization history
          </p>

          <p className="mt-1 text-xs text-muted-foreground">
            Your synchronization activity will
            appear here.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-border overflow-hidden rounded-lg border border-border">
          {history.map((run) => (
            <details
              key={run.id}
              className="group"
            >
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 p-3 transition-colors hover:bg-surface-elevated/50 [&::-webkit-details-marker]:hidden">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">
                    {formatDate(run.startedAt)}
                  </p>

                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatLabel(run.mode)}
                    {" · "}
                    {formatLabel(run.trigger)}
                    {" · "}
                    {formatDuration(
                      run.durationMs,
                    )}
                  </p>
                </div>

                <StatusBadge
                  status={run.status}
                />

                <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
              </summary>

              <div className="space-y-3 border-t border-border bg-background/50 p-3">
                <ResultMetrics result={run} />

                {run.errorCode && (
                  <div className="flex items-start gap-2 rounded-lg border border-warning/20 bg-warning/5 p-3">
                    <AlertCircle className="mt-0.5 size-4 shrink-0 text-warning" />

                    <div>
                      <p className="text-xs font-medium text-warning">
                        {formatLabel(
                          run.errorCode,
                        )}
                      </p>

                      <p className="mt-1 text-xs text-muted-foreground">
                        {getErrorDescription(
                          run.errorCode,
                        )}
                      </p>
                    </div>
                  </div>
                )}

                {run.hasMore && (
                  <p className="text-xs text-warning">
                    Additional synchronization
                    work remains.
                  </p>
                )}

                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span>
                    Started:{" "}
                    {formatDate(
                      run.startedAt,
                    )}
                  </span>

                  <span>
                    Finished:{" "}
                    {formatDate(
                      run.completedAt,
                      "Not finished",
                    )}
                  </span>
                </div>
              </div>
            </details>
          ))}
        </div>
      )}
    </div>
  );
}

function QueueProgress({
  account,
}: {
  account: GmailIntegrationStatus;
}) {
  const batch = account.activeBatch;

  if (!batch) return null;

  const progress = batch.progress;

  const completed =
    progress.processed +
    progress.ignored;

  const percentage =
    progress.total > 0
      ? Math.min(
          100,
          Math.round(
            (completed /
              progress.total) *
              100,
          ),
        )
      : 0;

  const discovering =
    batch.status === "DISCOVERING";

  return (
    <div className="space-y-4 rounded-lg border border-brand/20 bg-brand/5 p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Database className="size-4 text-brand-accent" />

          <p className="text-sm font-medium">
            {discovering
              ? "Message discovery"
              : "Message processing"}
          </p>
        </div>

        <span className="text-xs font-medium text-brand-accent">
          {formatLabel(batch.mode)}
        </span>
      </div>

      {discovering ? (
        <>
          <div className="h-1.5 overflow-hidden rounded-full bg-surface-elevated">
            <div
              className={`h-full w-1/3 rounded-full bg-primary ${
                account.isSyncing
                  ? "animate-pulse"
                  : ""
              }`}
            />
          </div>

          <p className="text-xs text-muted-foreground">
            {progress.total} messages
            discovered across{" "}
            {batch.discoveryPages} pages.
            Total discovery size is not yet
            known.
          </p>
        </>
      ) : (
        <>
          <div className="flex justify-between text-xs">
            <span className="text-muted-foreground">
              {completed} of {progress.total}{" "}
              resolved
            </span>

            <span className="font-medium text-brand-accent">
              {percentage}%
            </span>
          </div>

          <div
            role="progressbar"
            aria-label="Message processing progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percentage}
            className="h-1.5 overflow-hidden rounded-full bg-surface-elevated"
          >
            <div
              className="h-full rounded-full bg-primary transition-all duration-500"
              style={{
                width: `${percentage}%`,
              }}
            />
          </div>
        </>
      )}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Metric
          label="Pending"
          value={progress.pending}
          className="text-warning"
        />

        <Metric
          label="Ready"
          value={progress.ready}
          className="text-brand-accent"
        />

        <Metric
          label="Processed"
          value={progress.processed}
          className="text-success"
        />

        <Metric
          label="Ignored"
          value={progress.ignored}
        />
      </div>

      {!account.isSyncing && (
        <p className="text-xs text-muted-foreground">
          Unfinished synchronization progress
          is saved and can be resumed.
        </p>
      )}

      {batch.lastErrorCode && (
        <p className="text-xs text-warning">
          {getErrorDescription(
            batch.lastErrorCode,
          )}
        </p>
      )}
    </div>
  );
}

function AccountCard({
  account,
  backgroundSyncEnabled,
  action,
  result,
  error,
  onSync,
  onToggle,
  onDisconnect,
  expanded,
  onExpand,
}: {
  account: GmailIntegrationStatus;
  backgroundSyncEnabled: boolean;
  action?: AccountAction;
  result?: SyncResult;
  error?: string;
  onSync: () => void;
  onToggle: () => void;
  onDisconnect: () => void;
  expanded: boolean;
  onExpand: () => void;
}) {
  const active =
    account.status === "ACTIVE";

  const syncing =
    account.isSyncing ||
    action === "sync";

  const busy = Boolean(action);

  const latestRun =
    account.syncHistory[0];

  const authorizationRequired =
    !active ||
    latestRun?.errorCode ===
      "AUTHORIZATION_FAILED";

  const needsAttention =
    account.consecutiveSyncFailures > 0;

  const statusLabel = syncing
    ? "Synchronizing"
    : !active
      ? formatLabel(account.status)
      : authorizationRequired
        ? "Reconnect required"
        : needsAttention
          ? "Retry pending"
          : account.activeBatch
            ? "Work remaining"
            : account.lastSyncedAt
              ? "Idle"
              : "Awaiting first sync";

  const nextSyncLabel =
    !active
      ? "Disconnected"
      : !backgroundSyncEnabled
        ? "Globally paused"
        : !account.autoSyncEnabled
          ? "Manual only"
          : formatDate(
              account.nextSyncAt,
              "Awaiting scheduler",
            );

  const [confirmDisconnect, setConfirmDisconnect] =
    useState(false);

  return (
    <div className="overflow-hidden rounded-xl border border-border">
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={`gmail-account-${account.id}`}
        onClick={onExpand}
        className="flex w-full items-center gap-3 p-4 text-left transition-colors hover:bg-surface-elevated/50 sm:p-5"
      >
        <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand/10">
          <Mail className="size-5 text-brand-accent" />
        </div>

        <div className="min-w-0 flex-1">
          <p className="break-all text-sm font-semibold">
            {account.email}
          </p>

          <p className="mt-1 text-xs text-muted-foreground">
            Last synced:{" "}
            {formatDate(
              account.lastSyncedAt,
              "Not synchronized yet",
            )}
          </p>
        </div>

        <StatusBadge
          status={
            syncing
              ? "RUNNING"
              : account.status
          }
          label={
            syncing
              ? "Syncing"
              : active
                ? "Connected"
                : formatLabel(account.status)
          }
        />

        <ChevronDown
          className={`size-4 shrink-0 text-muted-foreground transition-transform ${
            expanded ? "rotate-180" : ""
          }`}
        />
      </button>

      <div
        id={`gmail-account-${account.id}`}
        hidden={!expanded}
      >
        <div className="space-y-5 border-t border-border p-4 sm:p-5">
      <div className="grid grid-cols-2 gap-2">
        <Metric
          label="Last successful sync"
          value={formatDate(
            account.lastSyncedAt,
            "Not synchronized yet",
          )}
        />

        <Metric
          label="Next eligible sync"
          value={nextSyncLabel}
        />

        <Metric
          label="Pending messages"
          value={
            account.activeBatch
              ?.progress.remaining ?? 0
          }
          className={
            account.activeBatch
              ? "text-brand-accent"
              : ""
          }
        />

        <Metric
          label="Synchronization status"
          value={statusLabel}
          className={
            syncing
              ? "text-brand-accent"
              : authorizationRequired ||
                  needsAttention
                ? "text-warning"
                : active &&
                    !account.activeBatch &&
                    account.lastSyncedAt
                  ? "text-success"
                  : ""
          }
        />
      </div>

      {active && (
        <div className="flex items-center justify-between gap-4 rounded-lg border border-border bg-background p-4">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">
              Automatic synchronization
            </p>

            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {backgroundSyncEnabled
                ? "Automatically check for application updates, normally every 15 minutes."
                : "Your preference is saved. Background synchronization is currently paused globally."}
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-label={`Automatic synchronization for ${account.email}`}
            aria-checked={
              account.autoSyncEnabled
            }
            disabled={
              busy ||
              authorizationRequired
            }
            onClick={onToggle}
            className={`relative h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50 ${
              account.autoSyncEnabled
                ? "bg-primary"
                : "bg-surface-elevated"
            }`}
          >
            <span
              className={`absolute left-1 top-1 size-4 rounded-full bg-white shadow-sm transition-transform ${
                account.autoSyncEnabled
                  ? "translate-x-5"
                  : "translate-x-0"
              }`}
            />
          </button>
        </div>
      )}

      {needsAttention && active && (
        <div className="flex items-start gap-2 rounded-lg border border-warning/20 bg-warning/5 p-3">
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-warning" />

          <div>
            <p className="text-xs font-medium text-warning">
              Synchronization needs attention
            </p>

            <p className="mt-1 text-xs text-muted-foreground">
              {getErrorDescription(
                latestRun?.errorCode ?? null,
              ) ??
                "A previous synchronization did not finish successfully."}
            </p>

            <p className="mt-1 text-xs text-muted-foreground">
              Consecutive failures:{" "}
              {account.consecutiveSyncFailures}
            </p>
          </div>
        </div>
      )}

      {syncing && !account.activeBatch && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-lg border border-brand/20 bg-brand/5 p-4"
        >
          <RefreshCw className="size-4 animate-spin text-brand-accent" />

          <div>
            <p className="text-sm font-medium">
              Synchronizing your inbox
            </p>

            <p className="mt-1 text-xs text-muted-foreground">
              Preparing Gmail synchronization.
            </p>
          </div>
        </div>
      )}

      <QueueProgress account={account} />

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger/10 p-3"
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
          className="space-y-3"
        >
          <div
            className={`flex items-center gap-2 rounded-lg border p-3 text-sm ${
              result.failed > 0 ||
              result.hasMore
                ? "border-warning/30 bg-warning/10 text-warning"
                : "border-success/30 bg-success/10 text-success"
            }`}
          >
            {result.failed > 0 ||
            result.hasMore ? (
              <AlertCircle className="size-4 shrink-0" />
            ) : (
              <CheckCircle2 className="size-4 shrink-0" />
            )}

            {result.failed > 0 ||
            result.hasMore
              ? "Synchronization partially completed. Progress has been saved."
              : "Synchronization completed successfully."}
          </div>

          <ResultMetrics result={result} />

          {result.hasMore && (
            <p className="text-xs text-muted-foreground">
              Use Sync now to resume, or allow
              automatic synchronization to
              continue when enabled.
            </p>
          )}

          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-accent hover:underline"
          >
            View dashboard
            <ArrowUpRight className="size-3.5" />
          </Link>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {active &&
          !authorizationRequired && (
            <button
              type="button"
              disabled={busy || syncing}
              onClick={onSync}
              className={primaryButtonClass}
            >
              <RefreshCw
                className={`size-3.5 ${
                  syncing
                    ? "animate-spin"
                    : ""
                }`}
              />

              {syncing
                ? "Syncing..."
                : account.activeBatch
                  ? "Resume sync"
                  : "Sync now"}
            </button>
          )}

        <a
          href="/api/integrations/gmail/connect"
          className={secondaryButtonClass}
        >
          <Link2 className="size-3.5" />
          Reconnect Gmail
        </a>

        {account.status !==
          "DISCONNECTED" && (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              setConfirmDisconnect(true)
            }
            className={`${secondaryButtonClass} text-danger`}
          >
            <Unplug className="size-3.5" />
            Disconnect
          </button>
        )}
      </div>

      {confirmDisconnect && (
        <div className="space-y-3 rounded-lg border border-danger/30 bg-danger/5 p-4">
          <p className="text-sm font-medium">
            Disconnect this Gmail account?
          </p>

          <p className="text-xs leading-relaxed text-muted-foreground">
            Synchronization will stop and
            stored authorization credentials
            will be cleared. Your imported
            applications, synchronization
            history and unfinished progress
            will be preserved.
          </p>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setConfirmDisconnect(false);
                onDisconnect();
              }}
              className="rounded-lg bg-danger px-3 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              Confirm disconnect
            </button>

            <button
              type="button"
              onClick={() =>
                setConfirmDisconnect(false)
              }
              className={secondaryButtonClass}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="border-t border-border pt-5">
        <SyncHistory
          history={account.syncHistory}
        />
      </div>
        </div>
      </div>
    </div>
  );
}

export function GmailIntegrationCard({
  initialStatus,
}: GmailIntegrationCardProps) {
  const [status, setStatus] =
    useState(initialStatus);

  const [expandedAccounts, setExpandedAccounts] =
    useState<string[]>(() => {
      const firstAccount =
        initialStatus.integrations.find(
          (account) => account.status === "ACTIVE",
        ) ?? initialStatus.integrations[0];

      return firstAccount
        ? [firstAccount.id]
        : [];
    });

  function toggleAccount(integrationId: string) {
    setExpandedAccounts((previous) =>
      previous.includes(integrationId)
        ? previous.filter(
            (id) => id !== integrationId,
          )
        : [...previous, integrationId],
    );
  }

  const [actions, setActions] =
    useState<
      Record<
        string,
        AccountAction | undefined
      >
    >({});

  const [results, setResults] =
    useState<Record<string, SyncResult>>(
      {},
    );

  const [errors, setErrors] =
    useState<Record<string, string>>({});

  const [refreshError, setRefreshError] =
    useState("");

  const [refreshing, setRefreshing] =
    useState(false);

  const activeActions = useRef(
    new Set<string>(),
  );

  const refreshSequence = useRef(0);

  const refreshController =
    useRef<AbortController | null>(null);

  const refreshStatus =
    useCallback(async () => {
      const sequence =
        ++refreshSequence.current;

      refreshController.current?.abort();

      const controller =
        new AbortController();

      refreshController.current =
        controller;

      setRefreshing(true);

      try {
        const response = await fetch(
          "/api/integrations/gmail/status",
          {
            method: "GET",
            cache: "no-store",
            signal: controller.signal,
          },
        );

        if (!response.ok) {
          throw new Error(
            "Unable to refresh synchronization status.",
          );
        }

        const data =
          (await response.json()) as GmailIntegrationStatusResponse;

        if (
          !Array.isArray(
            data.integrations,
          ) ||
          typeof data.backgroundSyncEnabled !==
            "boolean"
        ) {
          throw new Error(
            "Invalid synchronization status response.",
          );
        }

        if (
          sequence ===
          refreshSequence.current
        ) {
          setStatus(data);
          setRefreshError("");
        }
      } catch (error) {
        if (
          controller.signal.aborted ||
          sequence !==
            refreshSequence.current
        ) {
          return;
        }

        setRefreshError(
          error instanceof Error
            ? error.message
            : "Unable to refresh status.",
        );
      } finally {
        if (
          sequence ===
          refreshSequence.current
        ) {
          setRefreshing(false);
        }
      }
    }, []);

  const hasActiveSync =
    status.integrations.some(
      (account) =>
        account.isSyncing ||
        actions[account.id] === "sync",
    );

  useEffect(() => {
    const interval =
      hasActiveSync
        ? ACTIVE_POLL_INTERVAL_MS
        : POLL_INTERVAL_MS;

    const timer = window.setInterval(
      () => {
        if (
          document.visibilityState ===
          "visible"
        ) {
          void refreshStatus();
        }
      },
      interval,
    );

    function handleVisibilityChange() {
      if (
        document.visibilityState ===
        "visible"
      ) {
        void refreshStatus();
      }
    }

    document.addEventListener(
      "visibilitychange",
      handleVisibilityChange,
    );

    return () => {
      window.clearInterval(timer);

      document.removeEventListener(
        "visibilitychange",
        handleVisibilityChange,
      );
    };
  }, [hasActiveSync, refreshStatus]);

  useEffect(() => {
    function cancelPendingRefresh() {
      refreshSequence.current += 1;
      refreshController.current?.abort();
    }

    return cancelPendingRefresh;
  }, []);

  async function performAction(
    integrationId: string,
    action: AccountAction,
    autoSyncEnabled?: boolean,
  ) {
    if (
      activeActions.current.has(
        integrationId,
      )
    ) {
      return;
    }

    activeActions.current.add(
      integrationId,
    );

    setActions((previous) => ({
      ...previous,
      [integrationId]: action,
    }));

    setErrors((previous) => ({
      ...previous,
      [integrationId]: "",
    }));

    if (
      action === "sync" ||
      action === "disconnect"
    ) {
      setResults((previous) => {
        const next = { ...previous };
        delete next[integrationId];
        return next;
      });
    }

    try {
      const response = await fetch(
        `/api/integrations/gmail/${action}`,
        {
          method:
            action === "preferences"
              ? "PATCH"
              : "POST",

          headers: {
            "Content-Type":
              "application/json",
          },

          body: JSON.stringify({
            integrationId,

            ...(action === "preferences"
              ? { autoSyncEnabled }
              : {}),
          }),
        },
      );

      const data = await response.json();

      if (
        !response.ok ||
        !data.success
      ) {
        const fallback =
          action === "sync"
            ? "Unable to synchronize Gmail."
            : action === "preferences"
              ? "Unable to update synchronization preferences."
              : "Unable to disconnect Gmail.";

        const message =
          typeof data.error === "string"
            ? data.error
            : typeof data.message ===
                "string"
              ? data.message
              : fallback;

        throw new Error(message);
      }

      if (action === "sync") {
        setResults((previous) => ({
          ...previous,
          [integrationId]:
            data as SyncResult,
        }));
      }

      if (action === "preferences") {
        setStatus((previous) => ({
          ...previous,

          integrations:
            previous.integrations.map(
              (account) =>
                account.id ===
                integrationId
                  ? {
                      ...account,

                      autoSyncEnabled:
                        data.integration
                          .autoSyncEnabled,

                      nextSyncAt:
                        data.integration
                          .nextSyncAt,

                      automaticSyncAvailable:
                        previous.backgroundSyncEnabled &&
                        data.integration
                          .autoSyncEnabled &&
                        account.status ===
                          "ACTIVE",
                    }
                  : account,
            ),
        }));
      }
    } catch (error) {
      setErrors((previous) => ({
        ...previous,

        [integrationId]:
          error instanceof Error
            ? error.message
            : "An unexpected error occurred.",
      }));
    } finally {
      await refreshStatus();

      activeActions.current.delete(
        integrationId,
      );

      setActions((previous) => {
        const next = { ...previous };
        delete next[integrationId];
        return next;
      });
    }
  }

  return (
    <section className="surface-card space-y-6 p-4 sm:p-6">
      <div className="flex items-start gap-4">
        <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-brand/10">
          <Mail className="size-6 text-brand-accent" />
        </div>

        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold">
            Gmail
          </h2>

          <p className="mt-1 text-sm text-muted-foreground">
            Automatically import and track
            your job applications through
            email.
          </p>
        </div>

        <StatusBadge
          status={
            status.connected
              ? "ACTIVE"
              : "DISCONNECTED"
          }
          label={
            status.connected
              ? "Connected"
              : "Not connected"
          }
        />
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
            This platform cannot send,
            modify, or delete your emails.
            Your authorization credentials
            are encrypted before being
            stored.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-background p-4">
        <div className="flex items-center gap-3">
          {status.backgroundSyncEnabled ? (
            <Wifi className="size-5 shrink-0 text-success" />
          ) : (
            <WifiOff className="size-5 shrink-0 text-warning" />
          )}

          <div>
            <p className="text-sm font-medium">
              Background synchronization
            </p>

            <p className="mt-1 text-xs text-muted-foreground">
              {status.backgroundSyncEnabled
                ? "Automatic synchronization is globally enabled."
                : "Automatic synchronization is globally paused."}
            </p>
          </div>
        </div>

        <StatusBadge
          status={
            status.backgroundSyncEnabled
              ? "ACTIVE"
              : "PARTIAL"
          }
          label={
            status.backgroundSyncEnabled
              ? "Enabled"
              : "Paused"
          }
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold">
            Connected accounts
          </h3>

          <p className="mt-1 text-xs text-muted-foreground">
            {status.integrations.length}{" "}
            {status.integrations.length === 1
              ? "account"
              : "accounts"}{" "}
            · Times shown in Eastern Time
          </p>
        </div>

        <button
          type="button"
          disabled={refreshing}
          onClick={() =>
            void refreshStatus()
          }
          className={secondaryButtonClass}
        >
          <RefreshCw
            className={`size-3.5 ${
              refreshing
                ? "animate-spin"
                : ""
            }`}
          />

          Refresh status
        </button>
      </div>

      {refreshError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-warning/20 bg-warning/5 p-3"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-warning" />

          <p className="text-xs text-warning">
            {refreshError} Displayed
            information may be outdated.
          </p>
        </div>
      )}

      {status.integrations.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-8 text-center">
          <Mail className="mx-auto mb-3 size-8 text-muted-foreground" />

          <p className="text-sm font-medium">
            No Gmail accounts connected
          </p>

          <p className="mx-auto mt-2 max-w-sm text-xs leading-relaxed text-muted-foreground">
            Connect your Gmail account to
            start importing applications
            and tracking career-related
            email activity.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {status.integrations.map(
            (account) => (
              <AccountCard
                key={account.id}
                account={account}
                expanded={expandedAccounts.includes(
                  account.id,
                )}
                onExpand={() =>
                  toggleAccount(account.id)
                }
                backgroundSyncEnabled={
                  status.backgroundSyncEnabled
                }
                action={
                  actions[account.id]
                }
                result={
                  results[account.id]
                }
                error={
                  errors[account.id]
                }
                onSync={() =>
                  void performAction(
                    account.id,
                    "sync",
                  )
                }
                onToggle={() =>
                  void performAction(
                    account.id,
                    "preferences",
                    !account.autoSyncEnabled,
                  )
                }
                onDisconnect={() =>
                  void performAction(
                    account.id,
                    "disconnect",
                  )
                }
              />
            ),
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
        <a
          href="/api/integrations/gmail/connect"
          className={primaryButtonClass}
        >
          <Link2 className="size-4" />

          {status.connected
            ? "Connect another account"
            : "Connect Gmail"}
        </a>

        <span className="text-xs text-muted-foreground">
          Status updated:{" "}
          {formatDate(status.fetchedAt)}
        </span>
      </div>
    </section>
  );
}