export function calculatePercentage(
  numerator: number,
  denominator: number,
): number {
  if (denominator === 0) return 0;

  return Math.round((numerator / denominator) * 1000) / 10;
}

export function calculateGrowth(
  current: number,
  previous: number,
): number | null {
  if (previous === 0) {
    return current === 0 ? 0 : null;
  }

  return Math.round(
    ((current - previous) / previous) * 1000,
  ) / 10;
}

export function calculateAverage(
  values: number[],
): number | null {
  if (values.length === 0) return null;

  return Math.round(
    values.reduce((sum, value) => sum + value, 0) /
      values.length,
  );
}

export function formatPercentage(value: number): string {
  return `${value.toFixed(1)}%`;
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US").format(value);
}

export function formatCompactCurrency(
  value: number | null,
  currency = "USD",
): string {
  if (value === null) return "—";

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

export function getDateKey(
  date: Date,
  timezone: string,
): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const getPart = (type: string) =>
    parts.find((part) => part.type === type)?.value;

  return `${getPart("year")}-${getPart("month")}-${getPart("day")}`;
}

export function shiftDateKey(
  key: string,
  days: number,
): string {
  const date = new Date(`${key}T00:00:00Z`);

  date.setUTCDate(date.getUTCDate() + days);

  return date.toISOString().slice(0, 10);
}

export function getWeekStartKey(key: string): string {
  const date = new Date(`${key}T00:00:00Z`);
  const day = date.getUTCDay();
  const offset = (day + 6) % 7;

  return shiftDateKey(key, -offset);
}