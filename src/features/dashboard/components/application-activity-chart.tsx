"use client";

import {
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";

import type { ApplicationActivity } from "@/features/dashboard/dashboard.types";

import { chartTheme } from "@/config/charts";
import { DashboardPanel } from "./dashboard-panel";

interface ApplicationActivityChartProps {
  data: ApplicationActivity[];
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));
}

export function ApplicationActivityChart({
  data,
}: ApplicationActivityChartProps) {
  return (
    <DashboardPanel
      title="Application activity"
      description="Your career activity over the last 30 days"
    >
      <div className="h-[290px] w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            margin={{
              top: 10,
              right: 4,
              bottom: 0,
              left: -20,
            }}
            barGap={2}
          >
            <CartesianGrid
              vertical={false}
              stroke={chartTheme.grid}
              strokeDasharray="3 3"
            />

            <XAxis
              dataKey="date"
              tickFormatter={formatDate}
              tickLine={false}
              axisLine={false}
              tick={{
                fill: chartTheme.axis,
                fontSize: 11,
              }}
              minTickGap={24}
            />

            <YAxis
              allowDecimals={false}
              tickLine={false}
              axisLine={false}
              domain={[
                0,
                (dataMax: number) =>
                  Math.max(dataMax, 5),
              ]}
              tick={{
                fill: chartTheme.axis,
                fontSize: 11,
              }}
            />

            <Tooltip
              labelFormatter={(value) =>
                formatDate(String(value))
              }
              cursor={{
                fill: "var(--surface-hover)",
                opacity: 0.5,
              }}
              contentStyle={{
                background: chartTheme.tooltipBackground,
                border: `1px solid ${chartTheme.tooltipBorder}`,
                borderRadius: 8,
                color: chartTheme.tooltipForeground,
                fontSize: 12,
              }}
              labelStyle={{
                color: chartTheme.tooltipForeground,
              }}
            />

            <Legend
              iconType="circle"
              iconSize={8}
              wrapperStyle={{
                fontSize: 11,
                paddingTop: 16,
              }}
            />

            <Bar
              dataKey="applications"
              name="Applications"
              fill="var(--chart-1)"
              radius={[3, 3, 0, 0]}
              maxBarSize={16}
            />

            <Bar
              dataKey="responses"
              name="Responses"
              fill="var(--chart-2)"
              radius={[3, 3, 0, 0]}
              maxBarSize={16}
            />

            <Bar
              dataKey="interviews"
              name="Interviews"
              fill="var(--chart-6)"
              radius={[3, 3, 0, 0]}
              maxBarSize={16}
            />

            <Bar
              dataKey="offers"
              name="Offers"
              fill="var(--chart-3)"
              radius={[3, 3, 0, 0]}
              maxBarSize={16}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </DashboardPanel>
  );
}