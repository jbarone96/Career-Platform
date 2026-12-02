import { Suspense, type ReactNode } from "react";

import { AppShell } from "@/components/layout/app-shell";
import { requireUser } from "@/server/auth/require-user";

async function ProtectedWorkspace({
  children,
}: {
  children: ReactNode;
}) {
  const user = await requireUser();

  return (
    <AppShell
      user={{
        name: user.name,
        email: user.email,
      }}
    >
      {children}
    </AppShell>
  );
}

export default function WorkspaceLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh bg-background" />
      }
    >
      <ProtectedWorkspace>
        {children}
      </ProtectedWorkspace>
    </Suspense>
  );
}