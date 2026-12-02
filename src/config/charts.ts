export const chartColors = {
  primary: "var(--chart-1)",
  secondary: "var(--chart-2)",
  success: "var(--chart-3)",
  warning: "var(--chart-4)",
  danger: "var(--chart-5)",
  purple: "var(--chart-6)",
  pink: "var(--chart-7)",
  neutral: "var(--chart-8)",
} as const;

export const chartTheme = {
  grid: "var(--border)",
  axis: "var(--muted-foreground)",
  tooltipBackground: "var(--popover)",
  tooltipBorder: "var(--border)",
  tooltipForeground: "var(--popover-foreground)",
  cursor: "var(--surface-hover)",
} as const;

export const chartDefaults = {
  animationDuration: 350,
  strokeWidth: 2,
  barRadius: 4,
  fontSize: 12,
  margin: {
    top: 8,
    right: 8,
    bottom: 0,
    left: 0,
  },
} as const;