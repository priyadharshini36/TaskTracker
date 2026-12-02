/** Pure status-workflow rules (no DB, no server imports). */
import { can, STATUSES, type Role, type TaskStatus } from "../domain";

export const TRANSITIONS: Record<TaskStatus, readonly TaskStatus[]> = {
  NOT_STARTED: ["IN_PROGRESS", "ON_HOLD", "CANCELLED"],
  IN_PROGRESS: ["NOT_STARTED", "ON_HOLD", "PENDING_REVIEW", "COMPLETED", "CANCELLED"],
  ON_HOLD: ["NOT_STARTED", "IN_PROGRESS", "CANCELLED"],
  PENDING_REVIEW: ["IN_PROGRESS", "ON_HOLD", "COMPLETED", "CANCELLED"],
  COMPLETED: ["IN_PROGRESS"],
  CANCELLED: ["NOT_STARTED", "IN_PROGRESS"],
};

const CLOSED: readonly TaskStatus[] = ["COMPLETED", "CANCELLED"];

/** Structural rule only: is from -> to an allowed edge? */
export function isAllowedTransition(from: TaskStatus, to: TaskStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

/** Reopening a closed task is reserved for roles that can edit any task. */
export function canTransition(role: Role, from: TaskStatus, to: TaskStatus): boolean {
  if (!isAllowedTransition(from, to)) return false;
  if (CLOSED.includes(from) && !can(role, "task:edit-any")) return false;
  return true;
}

export function allowedNextStatuses(role: Role, from: TaskStatus): TaskStatus[] {
  return STATUSES.filter((s) => canTransition(role, from, s));
}

export interface StatusChangePlan {
  status: TaskStatus;
  percentComplete: number;
  /** "set" = stamp now, "clear" = null, "keep" = untouched */
  completedAt: "set" | "clear" | "keep";
}

/** Side effects of moving a task from `from` to `to`. */
export function planStatusChange(
  from: TaskStatus, to: TaskStatus, percent: number,
): StatusChangePlan {
  if (to === "COMPLETED") return { status: to, percentComplete: 100, completedAt: "set" };
  if (from === "COMPLETED") {
    // Reopened: it cannot still read 100%.
    return { status: to, percentComplete: Math.min(percent, 99), completedAt: "clear" };
  }
  return { status: to, percentComplete: percent, completedAt: "keep" };
}

/**
 * Editing progress: 100% on an open task is allowed but never auto-completes;
 * any progress on a not-started task moves it to IN_PROGRESS.
 */
export function statusForProgress(current: TaskStatus, percent: number): TaskStatus {
  return current === "NOT_STARTED" && percent > 0 ? "IN_PROGRESS" : current;
}
