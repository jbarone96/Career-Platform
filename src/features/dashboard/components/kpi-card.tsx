import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface KpiCardProps {
  title: string;
  value: string | number;
  description?: string;
  icon: LucideIcon;
  color?: string;
  className?: string;
}

export function KpiCard({
  title,
  value,
  description,
  icon: Icon,
  color = "var(--brand-accent)",
  className,
}: KpiCardProps) {
  return (
    <div
      className={cn(
        "surface-card min-w-0 p-5 transition-colors hover:border-brand/30",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-muted-foreground">
          {title}
        </p>

        <div
          className="flex size-9 shrink-0 items-center justify-center rounded-lg"
          style={{
            color,
            backgroundColor: `color-mix(in srgb, ${color} 12%, transparent)`,
          }}
        >
          <Icon className="size-[18px]" />
        </div>
      </div>

      <p className="metric-value mt-4 truncate text-3xl text-foreground">
        {value}
      </p>

      {description && (
        <p className="mt-2 text-xs text-muted-foreground">
          {description}
        </p>
      )}
    </div>
  );
}