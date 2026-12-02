"use client";

import Link from "next/link";
import {
  ChevronsUpDown,
  LogOut,
  Settings,
  UserRound,
} from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface UserMenuProps {
  user: {
    name?: string | null;
    email?: string | null;
  };
  logoutAction: () => Promise<void>;
}

export function UserMenu({
  user,
  logoutAction,
}: UserMenuProps) {
  const initials =
    user.name
      ?.trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() ||
    user.email?.[0]?.toUpperCase() ||
    "U";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Open account menu"
        className="flex items-center gap-3 rounded-lg p-1.5 text-left transition-colors hover:bg-surface-hover"
      >
        <div className="flex size-9 items-center justify-center rounded-full bg-brand/15 text-xs font-semibold text-brand-accent">
          {initials}
        </div>

        <div className="hidden max-w-36 sm:block">
          <p className="truncate text-sm font-medium text-foreground">
            {user.name ?? "My account"}
          </p>

          <p className="text-xs text-muted-foreground">
            Personal workspace
          </p>
        </div>

        <ChevronsUpDown className="hidden size-4 text-muted-foreground sm:block" />
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        className="w-60"
      >
        <DropdownMenuLabel>
          <p className="truncate font-medium">
            {user.name ?? "My account"}
          </p>

          <p className="truncate text-xs font-normal text-muted-foreground">
            {user.email}
          </p>
        </DropdownMenuLabel>

        <DropdownMenuSeparator />

        <DropdownMenuItem
          render={<Link href="/settings/profile" />}
        >
          <UserRound className="size-4" />
          My profile
        </DropdownMenuItem>

        <DropdownMenuItem
          render={<Link href="/settings" />}
        >
          <Settings className="size-4" />
          Settings
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        <DropdownMenuItem
          onClick={() => void logoutAction()}
          className="text-danger"
        >
          <LogOut className="size-4" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}