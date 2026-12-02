import Link from "next/link";
import { Plus } from "lucide-react";

interface DashboardHeaderProps {
  firstName: string;
}

export function DashboardHeader({
  firstName,
}: DashboardHeaderProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          Career Overview
        </h1>

        <p className="mt-1 text-sm text-muted-foreground">
          Welcome back, {firstName}. Here&apos;s your
          career intelligence overview.
        </p>
      </div>

      <Link
        href="/applications/new"
        className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
      >
        <Plus className="size-4" />
        Add application
      </Link>
    </div>
  );
}