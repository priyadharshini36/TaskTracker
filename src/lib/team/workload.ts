/** Pure workload aggregation + user-admin guards (no DB, safe in tests/clients). */
import { isOverdue, type Role, type TaskStatus } from "../domain";

export interface WorkloadTask {
  assignedTo: number | null;
  status: TaskStatus;
  dueDate: string | null;
  percentComplete: number;
}

export interface Workload {
  total: number;
  /** Not completed and not cancelled. */
  open: number;
  inProgress: number;
  /** Waiting to start or to move on: NOT_STARTED, ON_HOLD, PENDING_REVIEW. */
  pending: number;
  completed: number;
  cancelled: number;
  overdue: number;
  /** Average percent complete over non-cancelled tasks (completed count as 100). */
  progress: number;
}

export function emptyWorkload(): Workload {
  return { total: 0, open: 0, inProgress: 0, pending: 0, completed: 0, cancelled: 0, overdue: 0, progress: 0 };
}

/** Aggregates one person's tasks. */
export function summarizeTasks(list: WorkloadTask[], today: string): Workload {
  const w = emptyWorkload();
  let pctSum = 0;
  let pctCount = 0;
  for (const t of list) {
    w.total++;
    if (t.status === "CANCELLED") { w.cancelled++; continue; }
    pctCount++;
    pctSum += t.status === "COMPLETED" ? 100 : Math.max(0, Math.min(100, t.percentComplete));
    if (t.status === "COMPLETED") { w.completed++; continue; }
    w.open++;
    if (t.status === "IN_PROGRESS") w.inProgress++;
    else w.pending++;
    if (isOverdue(t, today)) w.overdue++;
  }
  w.progress = pctCount ? Math.round(pctSum / pctCount) : 0;
  return w;
}

/** Groups tasks by assignee and returns a workload for every given member id. */
export function aggregateWorkload(
  memberIds: number[], allTasks: WorkloadTask[], today: string,
): Map<number, Workload> {
  const byUser = new Map<number, WorkloadTask[]>(memberIds.map((id) => [id, []]));
  for (const t of allTasks) {
    if (t.assignedTo != null) byUser.get(t.assignedTo)?.push(t);
  }
  return new Map([...byUser].map(([id, list]) => [id, summarizeTasks(list, today)]));
}

/** Combined team totals. */
export function sumWorkloads(list: Workload[]): Workload {
  const t = emptyWorkload();
  let weighted = 0;
  let denom = 0;
  for (const w of list) {
    t.total += w.total; t.open += w.open; t.inProgress += w.inProgress; t.pending += w.pending;
    t.completed += w.completed; t.cancelled += w.cancelled; t.overdue += w.overdue;
    const n = w.total - w.cancelled;
    weighted += w.progress * n; denom += n;
  }
  t.progress = denom ? Math.round(weighted / denom) : 0;
  return t;
}

// ───────────────────────────────────────────── user-admin guards

interface AdminCandidate { id: number; role: Role; active: boolean }

/** True when applying `change` to user `id` would leave the system with no active ADMIN. */
export function wouldRemoveLastAdmin(
  all: AdminCandidate[], id: number, change: { role?: Role; active?: boolean },
): boolean {
  const had = all.some((u) => u.role === "ADMIN" && u.active);
  const left = all.some((u) => {
    const n = u.id === id ? { ...u, ...change } : u;
    return n.role === "ADMIN" && n.active;
  });
  return had && !left;
}
