import type { ReactNode } from "react";

import { signOut } from "@/auth";

import { AppSidebar } from "./app-sidebar";
import { AppHeader } from "./app-header";

interface AppShellProps {
  children: ReactNode;
  user: {
    name?: string | null;
    email?: string | null;
  };
}

export function AppShell({
  children,
  user,
}: AppShellProps) {
  async function logoutAction() {
    "use server";

    await signOut({
      redirectTo: "/login",
    });
  }

  return (
    <div className="min-h-dvh bg-background">
      {/* Desktop sidebar */}
      <div className="fixed inset-y-0 left-0 z-40 hidden w-[248px] border-r border-sidebar-border lg:block">
        <AppSidebar />
      </div>

      {/* Main workspace */}
      <div className="flex min-h-dvh min-w-0 flex-col lg:pl-[248px]">
        <AppHeader
          user={user}
          logoutAction={logoutAction}
        />

        <main
          id="main-content"
          className="min-w-0 flex-1"
        >
          {children}
        </main>
      </div>
    </div>
  );
}