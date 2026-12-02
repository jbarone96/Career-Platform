import Link from "next/link";

import {
  ArrowUpRight,
  BriefcaseBusiness,
  Plus,
} from "lucide-react";

import type { RecentApplication } from "@/features/dashboard/dashboard.types";

import { getApplicationStatus } from "@/constants/application-status";

import { formatCompactCurrency } from "@/features/dashboard/dashboard.utils";

import { DashboardPanel } from "./dashboard-panel";

interface RecentApplicationsProps {
  data: RecentApplication[];
}

function formatDate(value: string | null) {
  if (!value) return "—";

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "America/New_York",
  }).format(new Date(value));
}

function formatSalary(application: RecentApplication) {
  const { salaryMin, salaryMax, currency } =
    application;

  if (salaryMin === null && salaryMax === null) {
    return "—";
  }

  if (
    salaryMin !== null &&
    salaryMax !== null &&
    salaryMin !== salaryMax
  ) {
    return `${formatCompactCurrency(salaryMin, currency)} – ${formatCompactCurrency(salaryMax, currency)}`;
  }

  return formatCompactCurrency(
    salaryMin ?? salaryMax,
    currency,
  );
}

function getInitials(company: string) {
  return (
    company
      .normalize("NFKC")
      .replace(/[^\p{L}\p{N}\s]/gu, "")
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => Array.from(word)[0])
      .join("")
      .toUpperCase() || "?"
  );
}

export function RecentApplications({
  data,
}: RecentApplicationsProps) {
  return (
    <DashboardPanel
      title="Recent applications"
      description="Your latest application updates"
      action={
        <Link
          href="/applications"
          className="flex items-center gap-1 text-xs font-medium text-brand-accent hover:underline"
        >
          View all
          <ArrowUpRight className="size-3.5" />
        </Link>
      }
    >
      {data.length === 0 ? (
        <div className="flex min-h-[220px] flex-col items-center justify-center gap-3 text-center">
          <div className="flex size-12 items-center justify-center rounded-xl bg-surface-elevated">
            <BriefcaseBusiness className="size-6 text-muted-foreground" />
          </div>

          <h3 className="text-sm font-semibold">
            No applications yet
          </h3>

          <p className="max-w-xs text-xs text-muted-foreground">
            Add your first application to start
            tracking your career progress.
          </p>

          <Link
            href="/applications/new"
            className="mt-2 inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="size-4" />
            Add application
          </Link>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                <th className="pb-3 font-medium">
                  Company / Role
                </th>

                <th className="pb-3 font-medium">
                  Status
                </th>

                <th className="pb-3 font-medium">
                  Salary
                </th>

                <th className="pb-3 font-medium">
                  Applied
                </th>

                <th className="pb-3 text-right font-medium">
                  Details
                </th>
              </tr>
            </thead>

            <tbody>
              {data.map((application) => {
                const status = getApplicationStatus(
                  application.status,
                );

                const applicationUrl =
                  `/applications/${application.id}`;

                return (
                  <tr
                    key={application.id}
                    className="border-b border-border transition-colors last:border-0 hover:bg-surface-hover/30"
                  >
                    <td className="py-4 pr-4">
                      <Link
                        href={applicationUrl}
                        aria-label={`View ${application.title} at ${application.company}`}
                        className="group flex min-w-0 items-center gap-3 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-elevated text-xs font-semibold transition-colors group-hover:bg-brand/10 group-hover:text-brand-accent">
                          {getInitials(
                            application.company,
                          )}
                        </div>

                        <div className="min-w-0">
                          <p className="font-medium transition-colors group-hover:text-brand-accent">
                            {application.company}
                          </p>

                          <p className="mt-0.5 text-xs text-muted-foreground transition-colors group-hover:text-foreground">
                            {application.title}
                          </p>
                        </div>
                      </Link>
                    </td>

                    <td className="py-4 pr-4">
                      <span
                        className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium"
                        style={{
                          color: status.color,
                          background: `color-mix(in srgb, ${status.color} 12%, transparent)`,
                        }}
                      >
                        <span
                          className="size-1.5 rounded-full"
                          style={{
                            background: status.color,
                          }}
                        />

                        {status.label}
                      </span>
                    </td>

                    <td className="py-4 pr-4 text-xs tabular-nums">
                      {formatSalary(application)}
                    </td>

                    <td className="py-4 pr-4 text-xs text-muted-foreground">
                      {formatDate(application.appliedAt)}
                    </td>

                    <td className="py-4 text-right">
                      <Link
                        href={applicationUrl}
                        aria-label={`View ${application.company} application`}
                        className="inline-flex rounded-md p-2 text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <ArrowUpRight className="size-4" />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </DashboardPanel>
  );
}