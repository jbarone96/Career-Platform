"use client";

import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip,
} from "recharts";

import type { ApplicationStatusDistribution } from "@/features/dashboard/dashboard.types";

import { DashboardPanel } from "./dashboard-panel";

interface ApplicationStatusChartProps {
  data: ApplicationStatusDistribution[];
}

export function ApplicationStatusChart({
  data,
}: ApplicationStatusChartProps) {
  const total = data.reduce(
    (sum, item) => sum + item.count,
    0,
  );

  const chartData =
    total > 0
      ? data
      : [
          {
            status: "EMPTY",
            label: "No applications",
            count: 1,
            color: "var(--surface-elevated)",
          },
        ];

  return (
    <DashboardPanel
      title="Application status"
      description="Current application pipeline"
    >
      <div className="relative mx-auto h-[200px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={chartData}
              dataKey="count"
              nameKey="label"
              innerRadius={65}
              outerRadius={88}
              paddingAngle={total > 0 ? 3 : 0}
              stroke="none"
              startAngle={90}
              endAngle={-270}
            >
              {chartData.map((item) => (
                <Cell
                  key={item.status}
                  fill={item.color}
                />
              ))}
            </Pie>

            {total > 0 && (
              <Tooltip
                contentStyle={{
                  background: "var(--popover)",
                  border: "1px solid var(--border)",
                  borderRadius: 8,
                  fontSize: 12,
                }}
                itemStyle={{
                  color: "var(--foreground)",
                }}
              />
            )}
          </PieChart>
        </ResponsiveContainer>

        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="metric-value text-3xl">
            {total.toLocaleString()}
          </span>

          <span className="text-xs text-muted-foreground">
            Applications
          </span>
        </div>
      </div>

      {total === 0 ? (
        <p className="py-3 text-center text-xs text-muted-foreground">
          No applications to display yet.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-x-4 gap-y-3 pt-3">
          {data.map((item) => (
            <div
              key={item.status}
              className="flex min-w-0 items-center gap-2"
            >
              <span
                className="size-2 shrink-0 rounded-full"
                style={{ background: item.color }}
              />

              <span className="flex-1 truncate text-xs text-muted-foreground">
                {item.label}
              </span>

              <span className="text-xs font-medium tabular-nums">
                {item.count}
              </span>
            </div>
          ))}
        </div>
      )}
    </DashboardPanel>
  );
}