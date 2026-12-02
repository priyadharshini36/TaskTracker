/** Pure (DB-free) report types, parameter parsing and date-range resolution. Weeks start Monday. */
import { z } from "zod";

export const REPORT_TYPES = ["daily", "weekly", "monthly", "employee", "pending", "overdue", "completed"] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

export const REPORT_LABEL: Record<ReportType, string> = {
  daily: "Daily report",
  weekly: "Weekly report",
  monthly: "Monthly report",
  employee: "Employee-wise report",
  pending: "Pending tasks",
  overdue: "Overdue tasks",
  completed: "Completed tasks",
};

export const REPORT_HELP: Record<ReportType, string> = {
  daily: "Tasks created, due or completed on the chosen day.",
  weekly: "Tasks created, due or completed in the chosen Monday-Sunday week.",
  monthly: "Tasks created, due or completed in the chosen month.",
  employee: "Workload and results per employee for tasks active in the period.",
  pending: "Open tasks (not completed or cancelled), optionally limited by due date.",
  overdue: "Open tasks past their due date as of the end of the range (or today).",
  completed: "Tasks completed within the range.",
};

/** Types whose range is derived from a single anchor date. */
export const PERIOD_TYPES: readonly ReportType[] = ["daily", "weekly", "monthly"];

export interface DateRange { from: string | null; to: string | null }
export interface ResolvedRange extends DateRange { label: string }

const ISO = /^\d{4}-\d{2}-\d{2}$/;

function parse(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
function fmt(d: Date): string {
  return d.toISOString().slice(0, 10);
}
export function isValidISODate(s: string): boolean {
  return ISO.test(s) && fmt(parse(s)) === s;
}

export function addDays(iso: string, n: number): string {
  const d = parse(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return fmt(d);
}

export function weekRange(anchor: string): { from: string; to: string } {
  const d = parse(anchor);
  const from = addDays(anchor, -((d.getUTCDay() + 6) % 7));
  return { from, to: addDays(from, 6) };
}

export function monthRange(anchor: string): { from: string; to: string } {
  const d = parse(anchor);
  const from = fmt(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)));
  const to = fmt(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)));
  return { from, to };
}

/**
 * Resolves the effective range. Period reports use `anchor` (default `today`);
 * other reports use explicit from/to (either may be open). Swapped bounds are corrected.
 */
export function resolveRange(
  type: ReportType, today: string, opts: { anchor?: string | null; from?: string | null; to?: string | null } = {},
): ResolvedRange {
  if (type === "daily") {
    const a = opts.anchor && isValidISODate(opts.anchor) ? opts.anchor : today;
    return { from: a, to: a, label: a };
  }
  if (type === "weekly" || type === "monthly") {
    const a = opts.anchor && isValidISODate(opts.anchor) ? opts.anchor : today;
    const r = type === "weekly" ? weekRange(a) : monthRange(a);
    return { ...r, label: `${r.from} to ${r.to}` };
  }
  let from = opts.from && isValidISODate(opts.from) ? opts.from : null;
  let to = opts.to && isValidISODate(opts.to) ? opts.to : null;
  if (from && to && from > to) [from, to] = [to, from];
  const label = from && to ? `${from} to ${to}` : from ? `From ${from}` : to ? `Until ${to}` : "All dates";
  return { from, to, label };
}

export function inRange(date: string | null, r: DateRange): boolean {
  if (!date) return false;
  return (!r.from || date >= r.from) && (!r.to || date <= r.to);
}

const optionalDate = z.preprocess(
  (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
  z.string().refine(isValidISODate, "Use a valid date").optional(),
);

export const reportParamsSchema = z.object({
  type: z.enum(REPORT_TYPES).default("weekly"),
  date: optionalDate,
  from: optionalDate,
  to: optionalDate,
  employee: z.preprocess(
    (v) => (v === "" || v == null ? undefined : Number(v)),
    z.number().int().positive().optional(),
  ),
});
export type ReportParams = z.infer<typeof reportParamsSchema>;

/** Lenient parse for URL params: invalid values fall back to defaults instead of erroring. */
export function parseReportParams(raw: Record<string, string | string[] | undefined>): ReportParams {
  const pick = (k: string) => {
    const v = raw[k];
    return Array.isArray(v) ? v[0] : v;
  };
  const keys = ["type", "date", "from", "to", "employee"] as const;
  const out: Record<string, unknown> = {};
  for (const k of keys) {
    const one = z.object({ [k]: reportParamsSchema.shape[k] }).safeParse({ [k]: pick(k) });
    if (one.success && (one.data as Record<string, unknown>)[k] !== undefined) out[k] = (one.data as Record<string, unknown>)[k];
  }
  return reportParamsSchema.parse(out);
}

export function reportFileName(type: ReportType, range: ResolvedRange, ext: "xlsx" | "pdf"): string {
  const span = range.from && range.to ? (range.from === range.to ? range.from : `${range.from}_to_${range.to}`)
    : range.from ? `from_${range.from}` : range.to ? `until_${range.to}` : "all";
  return `task-report-${type}-${span}.${ext}`;
}
