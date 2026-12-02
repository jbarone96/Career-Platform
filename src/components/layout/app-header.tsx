"use client";

import { usePathname } from "next/navigation";
import { ChevronRight } from "lucide-react";

import { navigationItems } from "@/config/navigation";

import { MobileNavigation } from "./mobile-navigation";
import { UserMenu } from "./user-menu";

interface AppHeaderProps {
  user: {
    name?: string | null;
    email?: string | null;
  };
  logoutAction: () => Promise<void>;
}

export function AppHeader({
  user,
  logoutAction,
}: AppHeaderProps) {
  const pathname = usePathname();

  const currentPage = navigationItems.find(
    (item) =>
      pathname === item.href ||
      pathname.startsWith(`${item.href}/`),
  );

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-border bg-background/95 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <MobileNavigation />

        <div className="flex items-center gap-2 text-sm">
          <span className="hidden text-muted-foreground sm:inline">
            Workspace
          </span>

          <ChevronRight className="hidden size-3.5 text-muted-foreground sm:block" />

          <span className="truncate font-medium text-foreground">
            {currentPage?.title ?? "Overview"}
          </span>
        </div>
      </div>

      <UserMenu
        user={user}
        logoutAction={logoutAction}
      />
    </header>
  );
}