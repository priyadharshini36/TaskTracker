/** Pure report building: raw task rows in, a table-shaped Report out. Shared by UI, Excel and PDF. */
import { isClosed, isOverdue, PRIORITY_LABEL, STATUS_LABEL, type TaskPriority, type TaskStatus } from "../domain";
import { inRange, REPORT_LABEL, type DateRange, type ReportType, type ResolvedRange } from "./range";

export interface TaskRecord {
  taskNo: string;
  title: string;
  priority: TaskPriority;
  status: TaskStatus;
  percentComplete: number;
  startDate: string | null;
  dueDate: string | null;
  /** Local YYYY-MM-DD. */
  createdDate: string;
  completedDate: string | null;
  assigneeId: number | null;
  assigneeName: string | null;
}

export type Cell = string | number;
export interface ReportColumn { key: string; header: string; width: number; align?: "left" | "right" }
export interface Report {
  type: ReportType;
  title: string;
  range: ResolvedRange;
  scopeLabel: string;
  generatedOn: string;
  columns: ReportColumn[];
  rows: Cell[][];
  summary: { label: string; value: Cell }[];
}

const TASK_COLUMNS: ReportColumn[] = [
  { key: "taskNo", header: "ID", width: 10 },
  { key: "title", header: "Title", width: 36 },
  { key: "assignee", header: "Assignee", width: 18 },
  { key: "priority", header: "Priority", width: 10 },
  { key: "status", header: "Status", width: 15 },
  { key: "percent", header: "% done", width: 8, align: "right" },
  { key: "due", header: "Due", width: 12 },
  { key: "extra", header: "Detail", width: 22 },
];

const PRIORITY_ORDER: Record<TaskPriority, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };

export function daysBetween(a: string, b: string): number {
  const t = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  return Math.round((t(b) - t(a)) / 86_400_000);
}

/** The date "overdue" is measured against: range end when in the past, otherwise today. */
function overdueAsOf(range: DateRange, today: string): string {
  return range.to && range.to < today ? range.to : today;
}

/** Which tasks belong in each report type. */
export function selectTasks(type: ReportType, tasks: TaskRecord[], range: DateRange, today: string): TaskRecord[] {
  switch (type) {
    case "daily":
    case "weekly":
    case "monthly":
    case "employee":
      return tasks.filter((t) => inRange(t.createdDate, range) || inRange(t.dueDate, range) || inRange(t.completedDate, range));
    case "completed":
      return tasks.filter((t) => t.status === "COMPLETED" && inRange(t.completedDate ?? t.createdDate, range));
    case "pending":
      return tasks.filter((t) => !isClosed(t.status) && (!(range.from || range.to) || inRange(t.dueDate, range)));
    case "overdue": {
      const asOf = overdueAsOf(range, today);
      return tasks.filter((t) => isOverdue(t, asOf) && (!range.from || (t.dueDate ?? "") >= range.from));
    }
  }
}

function detail(type: ReportType, t: TaskRecord, today: string, range: DateRange): string {
  if (type === "completed") return t.completedDate ?? "";
  if (type === "overdue") return String(daysBetween(t.dueDate!, overdueAsOf(range, today)));
  if (isOverdue(t, today)) return `Overdue ${daysBetween(t.dueDate!, today)}d`;
  if (t.completedDate) return `Completed ${t.completedDate}`;
  return `Created ${t.createdDate}`;
}

function sortTasks(type: ReportType, a: TaskRecord, b: TaskRecord): number {
  if (type === "completed") return (b.completedDate ?? "").localeCompare(a.completedDate ?? "") || a.taskNo.localeCompare(b.taskNo);
  if (type === "overdue") return (a.dueDate ?? "").localeCompare(b.dueDate ?? "") || PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
  return (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] || a.taskNo.localeCompare(b.taskNo);
}

export function employeeRows(tasks: TaskRecord[], today: string) {
  const map = new Map<string, { name: string; total: number; completed: number; open: number; overdue: number; pct: number }>();
  for (const t of tasks) {
    const key = String(t.assigneeId ?? "none");
    const e = map.get(key) ?? { name: t.assigneeName ?? "Unassigned", total: 0, completed: 0, open: 0, overdue: 0, pct: 0 };
    e.total++;
    if (t.status === "COMPLETED") e.completed++;
    if (!isClosed(t.status)) e.open++;
    if (isOverdue(t, today)) e.overdue++;
    e.pct += t.percentComplete;
    map.set(key, e);
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function buildReport(input: {
  type: ReportType; tasks: TaskRecord[]; range: ResolvedRange; today: string; scopeLabel: string;
}): Report {
  const { type, range, today, scopeLabel } = input;
  const picked = selectTasks(type, input.tasks, range, today);
  const base = { type, title: REPORT_LABEL[type], range, scopeLabel, generatedOn: today };

  if (type === "employee") {
    const emps = employeeRows(picked, today);
    const sum = (f: (e: (typeof emps)[number]) => number) => emps.reduce((s, e) => s + f(e), 0);
    return {
      ...base,
      columns: [
        { key: "name", header: "Employee", width: 26 },
        { key: "total", header: "Tasks", width: 10, align: "right" },
        { key: "completed", header: "Completed", width: 12, align: "right" },
        { key: "open", header: "Open", width: 10, align: "right" },
        { key: "overdue", header: "Overdue", width: 10, align: "right" },
        { key: "rate", header: "Completion rate", width: 16, align: "right" },
        { key: "avg", header: "Avg % done", width: 12, align: "right" },
      ],
      rows: emps.map((e) => [
        e.name, e.total, e.completed, e.open, e.overdue,
        `${e.total ? Math.round((e.completed / e.total) * 100) : 0}%`, `${e.total ? Math.round(e.pct / e.total) : 0}%`,
      ]),
      summary: [
        { label: "Employees", value: emps.length }, { label: "Tasks", value: sum((e) => e.total) },
        { label: "Completed", value: sum((e) => e.completed) }, { label: "Overdue", value: sum((e) => e.overdue) },
      ],
    };
  }

  const sorted = [...picked].sort((a, b) => sortTasks(type, a, b));
  const columns = TASK_COLUMNS.map((c) =>
    c.key === "extra" ? { ...c, header: type === "overdue" ? "Days late" : type === "completed" ? "Completed on" : "Detail" } : c);
  const rows: Cell[][] = sorted.map((t) => [
    t.taskNo, t.title, t.assigneeName ?? "Unassigned", PRIORITY_LABEL[t.priority], STATUS_LABEL[t.status],
    `${t.percentComplete}%`, t.dueDate ?? "-", detail(type, t, today, range),
  ]);
  const count = (f: (t: TaskRecord) => boolean) => sorted.filter(f).length;
  return {
    ...base, columns, rows,
    summary: [
      { label: "Tasks", value: sorted.length },
      { label: "Completed", value: count((t) => t.status === "COMPLETED") },
      { label: "Open", value: count((t) => !isClosed(t.status)) },
      { label: "Overdue", value: count((t) => isOverdue(t, today)) },
    ],
  };
}
