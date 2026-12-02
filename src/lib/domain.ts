/**
 * Pure (DB-free, server-free) domain logic: enums, labels, permissions and the
 * overdue rule. Safe to import from client components and unit tests.
 */
export const ROLES = ["ADMIN", "MANAGER", "MEMBER", "VIEWER"] as const;
export type Role = (typeof ROLES)[number];

export const PRIORITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;
export type TaskPriority = (typeof PRIORITIES)[number];

export const STATUSES = [
  "NOT_STARTED", "IN_PROGRESS", "ON_HOLD", "PENDING_REVIEW", "COMPLETED", "CANCELLED",
] as const;
export type TaskStatus = (typeof STATUSES)[number];

export const STATUS_LABEL: Record<TaskStatus, string> = {
  NOT_STARTED: "Not started",
  IN_PROGRESS: "In progress",
  ON_HOLD: "On hold",
  PENDING_REVIEW: "Pending review",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

export const PRIORITY_LABEL: Record<TaskPriority, string> = {
  LOW: "Low", MEDIUM: "Medium", HIGH: "High", CRITICAL: "Critical",
};

export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: "Admin", MANAGER: "Manager", MEMBER: "Member", VIEWER: "Viewer",
};

export const CLOSED_STATUSES: readonly TaskStatus[] = ["COMPLETED", "CANCELLED"];

export function isClosed(status: TaskStatus): boolean {
  return CLOSED_STATUSES.includes(status);
}

/** Local calendar date as YYYY-MM-DD. */
export function todayISO(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Overdue is computed, never stored: due before today and not closed. */
export function isOverdue(
  task: { dueDate: string | null; status: TaskStatus },
  today: string = todayISO(),
): boolean {
  return !!task.dueDate && task.dueDate < today && !isClosed(task.status);
}

export function isDueToday(
  task: { dueDate: string | null; status: TaskStatus },
  today: string = todayISO(),
): boolean {
  return task.dueDate === today && !isClosed(task.status);
}

export function formatTaskNo(n: number): string {
  return `TSK-${String(n).padStart(4, "0")}`;
}

// ───────────────────────────────────────────────────────────── permissions

export type Permission =
  | "users:manage"
  | "task:create"
  | "task:assign"
  | "task:delete"
  | "task:edit-any"
  | "task:edit-own"
  | "task:comment"
  | "reports:view"
  | "reports:own"
  | "tasks:view";

const GRANTS: Record<Role, readonly Permission[]> = {
  ADMIN: [
    "users:manage", "task:create", "task:assign", "task:delete", "task:edit-any",
    "task:edit-own", "task:comment", "reports:view", "reports:own", "tasks:view",
  ],
  MANAGER: [
    "task:create", "task:assign", "task:delete", "task:edit-any", "task:edit-own",
    "task:comment", "reports:view", "reports:own", "tasks:view",
  ],
  MEMBER: ["task:create", "task:edit-own", "task:comment", "reports:own", "tasks:view"],
  VIEWER: ["tasks:view"],
};

export function can(role: Role | null | undefined, permission: Permission): boolean {
  return !!role && GRANTS[role].includes(permission);
}

/**
 * Can this user modify a specific task (status, progress, fields)?
 * Admin/Manager: any task. Member: only tasks assigned to or created by them.
 */
export function canModifyTask(
  user: { id: number; role: Role },
  task: { assignedTo: number | null; assignedBy: number | null },
): boolean {
  if (can(user.role, "task:edit-any")) return true;
  if (!can(user.role, "task:edit-own")) return false;
  return task.assignedTo === user.id || task.assignedBy === user.id;
}
