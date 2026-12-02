import { Suspense } from "react";

import { prisma } from "@/server/db/client";
import { requireUser } from "@/server/auth/require-user";

import { PageContainer } from "@/components/layout/page-container";

import {
  GmailIntegrationCard,
} from "@/features/settings/components/gmail-integration-card";

interface IntegrationsPageProps {
  searchParams: Promise<{
    gmail?: string;
  }>;
}

const messages: Record<string, string> = {
  connected: "Gmail connected successfully.",
  denied: "Gmail authorization was declined.",
  invalid_state: "Authorization expired or was invalid. Please try again.",
  missing_code: "Google did not return an authorization code.",
  error: "Unable to connect Gmail. Please try again.",
};

async function IntegrationsContent({
  searchParams,
}: IntegrationsPageProps) {
  const user = await requireUser();
  const params = await searchParams;

  const integrations =
    await prisma.emailIntegration.findMany({
      where: {
        userId: user.id,
        provider: "GMAIL",
      },
      select: {
        id: true,
        email: true,
        status: true,
        lastSyncedAt: true,
      },
      orderBy: {
        createdAt: "desc",
      },
    });

  const message = params.gmail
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
      integrations={integrations.map((integration) => ({
        ...integration,
        lastSyncedAt:
          integration.lastSyncedAt?.toISOString() ?? null,
      }))}
    />
    </PageContainer>
  );
}

export default function IntegrationsPage(
  props: IntegrationsPageProps,
) {
  return (
    <Suspense fallback={null}>
      <IntegrationsContent {...props} />
    </Suspense>
  );
}