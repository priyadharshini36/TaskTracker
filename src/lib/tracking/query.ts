/** Pure (DB-free) parsing/serialising of the tracking-view URL state and calendar maths. */
import { PRIORITIES, STATUSES, type TaskPriority, type TaskStatus } from "../domain";

export const SORT_KEYS = [
  "taskNo", "title", "assignedBy", "assignedTo", "start", "due", "priority", "status", "percent", "updated",
] as const;
export type SortKey = (typeof SORT_KEYS)[number];

export const PAGE_SIZES = [10, 25, 50, 100] as const;

export interface TaskQuery {
  q: string;
  status: TaskStatus[];
  priority: TaskPriority[];
  assignee: number | null;
  by: number | null;
  overdue: boolean;
  dueToday: boolean;
  mine: boolean;
  from: string | null;
  to: string | null;
  sort: SortKey;
  dir: "asc" | "desc";
  page: number;
  pageSize: number;
  /** Calendar month, YYYY-MM. */
  month: string | null;
}

export type RawParams = Record<string, string | string[] | undefined>;

export const DEFAULT_QUERY: TaskQuery = {
  q: "", status: [], priority: [], assignee: null, by: null, overdue: false, dueToday: false, mine: false,
  from: null, to: null, sort: "updated", dir: "desc", page: 1, pageSize: 10, month: null,
};

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const isDate = (s: string | undefined | null): s is string =>
  !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
const posInt = (s: string | undefined) => {
  const n = Number(s);
  return s && Number.isInteger(n) && n > 0 ? n : null;
};
const flag = (s: string | undefined) => s === "1" || s === "true";

function pickList<T extends string>(raw: string | undefined, allowed: readonly T[]): T[] {
  if (!raw) return [];
  const set = new Set(raw.split(","));
  return allowed.filter((a) => set.has(a));
}

/** Never throws: invalid or unknown values fall back to defaults. */
export function parseTaskQuery(sp: RawParams): TaskQuery {
  const sort = first(sp.sort);
  const dir = first(sp.dir);
  const size = Number(first(sp.size));
  const month = first(sp.month);
  const from = first(sp.from);
  const to = first(sp.to);
  return {
    q: (first(sp.q) ?? "").trim().slice(0, 100),
    status: pickList(first(sp.status), STATUSES),
    priority: pickList(first(sp.priority), PRIORITIES),
    assignee: posInt(first(sp.assignee)),
    by: posInt(first(sp.by)),
    overdue: flag(first(sp.overdue)),
    dueToday: flag(first(sp.today)),
    mine: flag(first(sp.mine)),
    from: isDate(from) ? from : null,
    to: isDate(to) ? to : null,
    sort: (SORT_KEYS as readonly string[]).includes(sort ?? "") ? (sort as SortKey) : DEFAULT_QUERY.sort,
    dir: dir === "asc" || dir === "desc" ? dir : DEFAULT_QUERY.dir,
    page: posInt(first(sp.page)) ?? 1,
    pageSize: (PAGE_SIZES as readonly number[]).includes(size) ? size : DEFAULT_QUERY.pageSize,
    month: month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : null,
  };
}

/** Serialise to a query string (no leading "?"), omitting defaults. */
export function toQueryString(q: TaskQuery): string {
  const p = new URLSearchParams();
  if (q.q) p.set("q", q.q);
  if (q.status.length) p.set("status", q.status.join(","));
  if (q.priority.length) p.set("priority", q.priority.join(","));
  if (q.assignee) p.set("assignee", String(q.assignee));
  if (q.by) p.set("by", String(q.by));
  if (q.overdue) p.set("overdue", "1");
  if (q.dueToday) p.set("today", "1");
  if (q.mine) p.set("mine", "1");
  if (q.from) p.set("from", q.from);
  if (q.to) p.set("to", q.to);
  if (q.sort !== DEFAULT_QUERY.sort) p.set("sort", q.sort);
  if (q.dir !== DEFAULT_QUERY.dir) p.set("dir", q.dir);
  if (q.page > 1) p.set("page", String(q.page));
  if (q.pageSize !== DEFAULT_QUERY.pageSize) p.set("size", String(q.pageSize));
  if (q.month) p.set("month", q.month);
  return p.toString();
}

/** Filter-only query string (drops paging/sort/month) for carrying filters between views. */
export function filtersOnlyQueryString(q: TaskQuery): string {
  return toQueryString({ ...q, page: 1, sort: DEFAULT_QUERY.sort, dir: DEFAULT_QUERY.dir, pageSize: DEFAULT_QUERY.pageSize, month: null });
}

export function activeFilterCount(q: TaskQuery): number {
  return [q.q, q.status.length, q.priority.length, q.assignee, q.by, q.overdue, q.dueToday, q.mine, q.from, q.to]
    .filter(Boolean).length;
}

// ───────────────────────────────────────────────────────────── calendar

const iso = (d: Date) => d.toISOString().slice(0, 10);

export function currentMonth(today: string): string {
  return today.slice(0, 7);
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  return iso(new Date(Date.UTC(y, m - 1 + delta, 1))).slice(0, 7);
}

/** Monday-first grid covering the whole month: array of weeks of ISO dates. */
export function monthGrid(month: string): { weeks: string[][]; start: string; end: string } {
  const [y, m] = month.split("-").map(Number);
  const offset = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const start = Date.UTC(y, m - 1, 1 - offset);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const weekCount = Math.ceil((offset + daysInMonth) / 7);
  const weeks: string[][] = [];
  for (let w = 0; w < weekCount; w++) {
    weeks.push(Array.from({ length: 7 }, (_, i) => iso(new Date(start + (w * 7 + i) * 86_400_000))));
  }
  return { weeks, start: weeks[0][0], end: weeks[weekCount - 1][6] };
}

export function groupByDate<T extends { dueDate: string | null }>(items: T[]): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const t of items) {
    if (!t.dueDate) continue;
    const list = map.get(t.dueDate) ?? [];
    list.push(t);
    map.set(t.dueDate, list);
  }
  return map;
}

/** Escapes LIKE wildcards so user input matches literally. */
export function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, (c) => `\\${c}`);
}
