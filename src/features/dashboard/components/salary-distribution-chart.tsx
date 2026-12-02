"use client";

import {
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

import type { SalaryDistribution } from "@/features/dashboard/dashboard.types";

import { chartTheme } from "@/config/charts";
import { DashboardPanel } from "./dashboard-panel";

interface SalaryDistributionChartProps {
  data: SalaryDistribution[];
}

export function SalaryDistributionChart({
  data,
}: SalaryDistributionChartProps) {
  const total = data.reduce(
    (sum, item) => sum + item.count,
    0,
  );

  return (
    <DashboardPanel
      title="Salary distribution"
      description="Compensation across submitted applications"
    >
      {total === 0 ? (
        <div className="flex h-[240px] flex-col items-center justify-center gap-2 text-center">
          <span className="text-sm font-medium">
            No compensation data
          </span>

          <p className="max-w-56 text-xs text-muted-foreground">
            Salary information will appear as you
            record compensation details.
          </p>
        </div>
      ) : (
        <div className="h-[240px] min-w-0">
          <ResponsiveContainer
            width="100%"
            height="100%"
          >
            <BarChart
              data={data}
              margin={{
                top: 10,
                right: 0,
                bottom: 30,
                left: -25,
              }}
            >
              <CartesianGrid
                vertical={false}
                stroke={chartTheme.grid}
                strokeDasharray="3 3"
              />

              <XAxis
                dataKey="range"
                tickLine={false}
                axisLine={false}
                interval={0}
                angle={-35}
                textAnchor="end"
                tick={{
                  fill: chartTheme.axis,
                  fontSize: 10,
                }}
              />

              <YAxis
                allowDecimals={false}
                axisLine={false}
                tickLine={false}
                tick={{
                  fill: chartTheme.axis,
                  fontSize: 11,
                }}
              />

              <Tooltip
                cursor={{
                  fill: "var(--surface-hover)",
                  opacity: 0.5,
                }}
                contentStyle={{
                  background: "var(--popover)",
                  border: "1px solid var(--border)",
                  borderRadius: 8,
                  fontSize: 12,
                }}
                labelStyle={{
                  color: "var(--foreground)",
                }}
                itemStyle={{
                  color: "var(--foreground)",
                }}
              />

              <Bar
                dataKey="count"
                name="Applications"
                fill="var(--chart-1)"
                radius={[4, 4, 0, 0]}
                maxBarSize={32}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </DashboardPanel>
  );
}