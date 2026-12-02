import {
  BriefcaseBusiness,
  MessageSquare,
  CalendarDays,
  Trophy,
  DollarSign,
} from "lucide-react";

import type { DashboardMetrics } from "../dashboard.types";

import {
  formatNumber,
  formatPercentage,
  formatCompactCurrency,
} from "../dashboard.utils";

import { KpiCard } from "./kpi-card";

interface KpiGridProps {
  metrics: DashboardMetrics;
  currency?: string;
}

export function KpiGrid({
  metrics,
  currency = "USD",
}: KpiGridProps) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
      <KpiCard
        title="Total applications"
        value={formatNumber(metrics.totalApplications)}
        description={`${metrics.applicationsThisWeek} submitted this week`}
        icon={BriefcaseBusiness}
        color="var(--chart-1)"
      />

      <KpiCard
        title="Response rate"
        value={
          metrics.totalApplications
            ? formatPercentage(metrics.responseRate)
            : "—"
        }
        description={`${metrics.totalResponses} responses received`}
        icon={MessageSquare}
        color="var(--chart-2)"
      />

      <KpiCard
        title="Interviews"
        value={formatNumber(metrics.totalInterviews)}
        description={
          metrics.totalApplications
            ? `${formatPercentage(metrics.interviewRate)} conversion rate`
            : "No applications yet"
        }
        icon={CalendarDays}
        color="var(--chart-6)"
      />

      <KpiCard
        title="Offers received"
        value={formatNumber(metrics.totalOffers)}
        description={
          metrics.totalApplications
            ? `${formatPercentage(metrics.offerRate)} offer rate`
            : "No applications yet"
        }
        icon={Trophy}
        color="var(--chart-3)"
      />

      <KpiCard
        title="Average target salary"
        value={formatCompactCurrency(
          metrics.averageTargetSalary,
          currency,
        )}
        description="Across submitted applications"
        icon={DollarSign}
        color="var(--chart-4)"
      />
    </div>
  );
}