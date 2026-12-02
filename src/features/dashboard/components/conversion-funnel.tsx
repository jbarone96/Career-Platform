import type { ConversionStage } from "@/features/dashboard/dashboard.types";

import { DashboardPanel } from "./dashboard-panel";

interface ConversionFunnelProps {
  data: ConversionStage[];
}

export function ConversionFunnel({
  data,
}: ConversionFunnelProps) {
  return (
    <DashboardPanel
      title="Conversion funnel"
      description="Progress through your application pipeline"
    >
      <div className="space-y-5">
        {data.map((stage) => (
          <div key={stage.stage}>
            <div className="mb-2 flex items-center justify-between gap-3">
              <span className="text-sm font-medium">
                {stage.stage}
              </span>

              <div className="flex items-center gap-3">
                <span className="text-xs text-muted-foreground">
                  {stage.count.toLocaleString()}
                </span>

                <span className="w-14 text-right text-xs font-medium tabular-nums">
                  {stage.percentage.toFixed(1)}%
                </span>
              </div>
            </div>

            <div
              className="h-2.5 overflow-hidden rounded-full bg-surface-elevated"
              role="progressbar"
              aria-label={stage.stage}
              aria-valuenow={Math.min(stage.percentage, 100)}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${Math.min(stage.percentage, 100)}%`,
                  background: stage.color,
                }}
              />
            </div>
          </div>
        ))}
      </div>

      <p className="mt-5 text-xs text-muted-foreground">
        Conversion percentages are relative to total
        submitted applications.
      </p>
    </DashboardPanel>
  );
}