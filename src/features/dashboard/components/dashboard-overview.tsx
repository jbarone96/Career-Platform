import { PageContainer } from "@/components/layout/page-container";

import type { DashboardData } from "@/features/dashboard/dashboard.types";

import { DashboardHeader } from "./dashboard-header";
import { KpiGrid } from "./kpi-grid";
import { ApplicationActivityChart } from "./application-activity-chart";
import { ApplicationStatusChart } from "./application-status-chart";
import { ConversionFunnel } from "./conversion-funnel";
import { SalaryDistributionChart } from "./salary-distribution-chart";
import { TopRolesChart } from "./top-roles-chart";
import { GoalProgress } from "./goal-progress";
import { RecentApplications } from "./recent-applications";

interface DashboardOverviewProps {
  data: DashboardData;
  firstName: string;
  currency?: string;
}

export function DashboardOverview({
  data,
  firstName,
  currency = "USD",
}: DashboardOverviewProps) {
  return (
    <PageContainer>
      <DashboardHeader firstName={firstName} />

      <KpiGrid
        metrics={data.metrics}
        currency={currency}
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="min-w-0 xl:col-span-2">
          <ApplicationActivityChart
            data={data.activity}
          />
        </div>

        <ApplicationStatusChart
          data={data.statuses}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
        <ConversionFunnel data={data.conversion} />

        <SalaryDistributionChart
          data={data.salaries}
        />

        <TopRolesChart data={data.roles} />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="min-w-0 xl:col-span-2">
          <RecentApplications
            data={data.recentApplications}
          />
        </div>

        <GoalProgress goal={data.weeklyGoal} />
      </div>
    </PageContainer>
  );
}