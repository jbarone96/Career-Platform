import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import type { DashboardGoal } from "@/features/dashboard/dashboard.types";

import { DashboardPanel } from "./dashboard-panel";

interface GoalProgressProps {
  goal: DashboardGoal;
}

export function GoalProgress({
  goal,
}: GoalProgressProps) {
  const radius = 64;
  const circumference = 2 * Math.PI * radius;

  const percentage = Math.max(
    0,
    Math.min(goal.percentage, 100),
  );

  const offset =
    circumference * (1 - percentage / 100);

  return (
    <DashboardPanel
      title="Weekly application goal"
      description="Stay consistent with your targets"
      action={
        <Link
          href="/goals"
          aria-label="View goals"
          className="rounded-md p-1 text-muted-foreground hover:bg-surface-hover hover:text-foreground"
        >
          <ArrowUpRight className="size-4" />
        </Link>
      }
    >
      <div className="relative mx-auto size-[180px]">
        <svg
          viewBox="0 0 160 160"
          className="size-full"
          aria-hidden="true"
        >
          <circle
            cx="80"
            cy="80"
            r={radius}
            fill="none"
            stroke="var(--surface-elevated)"
            strokeWidth="10"
          />

          <circle
            cx="80"
            cy="80"
            r={radius}
            fill="none"
            stroke="var(--success)"
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            transform="rotate(-90 80 80)"
            className="transition-all duration-700"
          />
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="metric-value text-3xl">
            {Math.round(goal.percentage)}%
          </span>

          <span className="mt-1 text-xs text-muted-foreground">
            {goal.current} / {goal.target}
          </span>
        </div>
      </div>

      <div className="mt-3 text-center">
        <p className="text-sm font-medium">
          {goal.remaining === 0
            ? "Weekly goal achieved!"
            : `${goal.remaining} applications remaining`}
        </p>

        <p className="mt-1 text-xs text-muted-foreground">
          Resets every Monday
        </p>
      </div>
    </DashboardPanel>
  );
}