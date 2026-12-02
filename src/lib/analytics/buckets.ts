/** Pure (DB-free) time bucketing for completion trends. Weeks start on Monday. */
export type Granularity = "week" | "month";

export interface TrendPoint { key: string; label: string; count: number }

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function parse(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
function fmt(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** First day of the bucket (Monday for weeks, the 1st for months) containing `iso`. */
export function bucketStart(iso: string, g: Granularity): string {
  const d = parse(iso);
  if (g === "month") d.setUTCDate(1);
  else d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return fmt(d);
}

function addBuckets(startIso: string, g: Granularity, n: number): string {
  const d = parse(startIso);
  if (g === "month") d.setUTCMonth(d.getUTCMonth() + n);
  else d.setUTCDate(d.getUTCDate() + 7 * n);
  return fmt(d);
}

function labelOf(startIso: string, g: Granularity): string {
  const d = parse(startIso);
  return g === "month"
    ? `${MONTHS[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}`
    : `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

/** The `count` most recent buckets ending with the one containing `today`, oldest first. */
export function recentBuckets(today: string, g: Granularity, count: number): { key: string; label: string }[] {
  const last = bucketStart(today, g);
  const out: { key: string; label: string }[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const key = addBuckets(last, g, -i);
    out.push({ key, label: labelOf(key, g) });
  }
  return out;
}

/** Sums per-day counts into zero-filled buckets; days outside the window are ignored. */
export function bucketCounts(
  days: { day: string; count: number }[],
  today: string,
  g: Granularity,
  count: number,
): TrendPoint[] {
  const buckets = recentBuckets(today, g, count);
  const totals = new Map(buckets.map((b) => [b.key, 0]));
  for (const { day, count: c } of days) {
    const k = bucketStart(day, g);
    if (totals.has(k)) totals.set(k, (totals.get(k) ?? 0) + c);
  }
  return buckets.map((b) => ({ ...b, count: totals.get(b.key) ?? 0 }));
}

export const TREND_WINDOW: Record<Granularity, number> = { week: 12, month: 6 };
