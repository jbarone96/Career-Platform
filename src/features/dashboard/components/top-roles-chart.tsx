import type { RoleDistribution } from "@/features/dashboard/dashboard.types";

import { DashboardPanel } from "./dashboard-panel";

interface TopRolesChartProps {
  data: RoleDistribution[];
}

export function TopRolesChart({
  data,
}: TopRolesChartProps) {
  const maximum = Math.max(
    ...data.map((item) => item.count),
    1,
  );

  return (
    <DashboardPanel
      title="Top applied roles"
      description="Your most frequently targeted positions"
    >
      {data.length === 0 ? (
        <div className="flex h-[240px] flex-col items-center justify-center gap-2 text-center">
          <span className="text-sm font-medium">
            No role data yet
          </span>

          <p className="max-w-56 text-xs text-muted-foreground">
            Your most frequently applied job titles
            will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {data.map((item, index) => (
            <div key={item.role}>
              <div className="mb-2 flex items-center gap-2">
                <span className="w-5 text-xs text-muted-foreground">
                  {String(index + 1).padStart(2, "0")}
                </span>

                <span
                  className="flex-1 truncate text-xs font-medium"
                  title={item.role}
                >
                  {item.role}
                </span>

                <span className="text-xs tabular-nums text-muted-foreground">
                  {item.count}
                </span>
              </div>

              <div className="h-2 overflow-hidden rounded-full bg-surface-elevated">
                <div
                  className="h-full rounded-full bg-brand"
                  style={{
                    width: `${(item.count / maximum) * 100}%`,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </DashboardPanel>
  );
}