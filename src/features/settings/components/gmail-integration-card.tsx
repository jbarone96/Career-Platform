import {
  Mail,
  Check,
  ShieldCheck,
  Link2,
  RefreshCw,
} from "lucide-react";

interface GmailIntegration {
  id: string;
  email: string;
  status: string;
  lastSyncedAt: Date | null;
}

interface GmailIntegrationCardProps {
  integrations: GmailIntegration[];
}

const features = [
  "Automatically import job applications",
  "Detect application confirmations",
  "Track recruiter responses and interviews",
  "Detect rejections and offers",
  "Keep your career analytics up to date",
];

export function GmailIntegrationCard({
  integrations,
}: GmailIntegrationCardProps) {
  const activeIntegrations = integrations.filter(
    (integration) =>
      integration.status === "ACTIVE",
  );

  const connected = activeIntegrations.length > 0;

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
            Mission 2030 cannot send, modify, or delete
            your emails. Your authorization credentials
            are encrypted before being stored.
          </p>
        </div>
      </div>

      {connected && (
        <div className="space-y-3">
          {activeIntegrations.map((integration) => (
            <div
              key={integration.id}
              className="flex items-center justify-between gap-3 rounded-lg border border-border p-4"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {integration.email}
                </p>

                <p className="mt-1 text-xs text-muted-foreground">
                  {integration.lastSyncedAt
                    ? `Last synced ${integration.lastSyncedAt.toISOString().slice(0, 10)}`
                    : "Waiting for initial synchronization"}
                </p>
              </div>

              <button
                disabled
                title="Synchronization is not implemented yet"
                className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs font-medium opacity-50"
              >
                <RefreshCw className="size-3.5" />
                Sync now
              </button>
            </div>
          ))}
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