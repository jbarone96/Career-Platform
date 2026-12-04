import { Suspense } from "react";

import {
  requireUser,
} from "@/server/auth/require-user";

import {
  PageContainer,
} from "@/components/layout/page-container";

import {
  GmailIntegrationCard,
} from "@/features/settings/components/gmail-integration-card";

import {
  getGmailIntegrationStatus,
} from "@/server/integrations/gmail/gmail.status";

interface IntegrationsPageProps {
  searchParams: Promise<{
    gmail?: string;
  }>;
}

const messages: Record<string, string> = {
  connected:
    "Gmail connected successfully.",

  denied:
    "Gmail authorization was declined.",

  invalid_state:
    "Authorization expired or was invalid. Please try again.",

  missing_code:
    "Google did not return an authorization code.",

  error:
    "Unable to connect Gmail. Please try again.",
};

async function IntegrationsContent({
  searchParams,
}: IntegrationsPageProps) {
  const user = await requireUser();

  const [params, status] =
    await Promise.all([
      searchParams,

      getGmailIntegrationStatus(
        user.id,
      ),
    ]);

  const message =
    params.gmail &&
    Object.hasOwn(
      messages,
      params.gmail,
    )
      ? messages[params.gmail]
      : undefined;

  return (
    <PageContainer className="max-w-[1000px]">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">
          Integrations
        </h1>

        <p className="mt-1 text-sm text-muted-foreground">
          Connect your accounts to automate your
          career intelligence.
        </p>
      </div>

      {message && (
        <div
          role="status"
          className={`rounded-lg border p-4 text-sm ${
            params.gmail === "connected"
              ? "border-success/30 bg-success/10 text-success"
              : "border-danger/30 bg-danger/10 text-danger"
          }`}
        >
          {message}
        </div>
      )}

      <GmailIntegrationCard
        initialStatus={status}
      />
    </PageContainer>
  );
}

function IntegrationsLoading() {
  return (
    <PageContainer className="max-w-[1000px]">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">
          Integrations
        </h1>

        <p className="mt-1 text-sm text-muted-foreground">
          Connect your accounts to automate your
          career intelligence.
        </p>
      </div>

      <div
        role="status"
        aria-label="Loading integrations"
        className="surface-card animate-pulse space-y-5 p-6"
      >
        <div className="flex items-center gap-4">
          <div className="size-12 rounded-xl bg-surface-elevated" />

          <div className="flex-1 space-y-2">
            <div className="h-4 w-24 rounded bg-surface-elevated" />

            <div className="h-3 w-2/3 rounded bg-surface-elevated" />
          </div>
        </div>

        <div className="h-24 rounded-lg bg-surface-elevated" />

        <div className="grid grid-cols-2 gap-3">
          {Array.from(
            { length: 4 },
            (_, index) => (
              <div
                key={index}
                className="h-20 rounded-lg bg-surface-elevated"
              />
            ),
          )}
        </div>
      </div>
    </PageContainer>
  );
}

export default function IntegrationsPage(
  props: IntegrationsPageProps,
) {
  return (
    <Suspense
      fallback={<IntegrationsLoading />}
    >
      <IntegrationsContent {...props} />
    </Suspense>
  );
}