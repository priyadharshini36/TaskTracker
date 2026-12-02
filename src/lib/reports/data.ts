/** Server-side report data layer: access scoping + DB fetch, then the pure builder. UI and exports both call this. */
import "server-only";
import { eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { tasks, users } from "@/db/schema";
import { can, todayISO, type Role } from "../domain";
import { buildReport, type Report, type TaskRecord } from "./build";
import { resolveRange, type ReportParams } from "./range";

export interface ReportUser { id: number; name: string; role: Role }

export class ReportAccessError extends Error {}

/** MANAGER+ may report on anyone (optionally one employee); MEMBER is pinned to their own tasks. */
export function resolveScope(user: ReportUser, requested?: number): { employeeId: number | null } {
  if (can(user.role, "reports:view")) return { employeeId: requested ?? null };
  if (can(user.role, "reports:own")) return { employeeId: user.id };
  throw new ReportAccessError("You do not have access to reports.");
}

export async function getReport(user: ReportUser, params: ReportParams): Promise<Report> {
  const scope = resolveScope(user, params.employee);
  const today = todayISO();
  const range = resolveRange(params.type, today, { anchor: params.date, from: params.from, to: params.to });
  const assignee = alias(users, "assignee");

  const q = db.select({
    taskNo: tasks.taskNo, title: tasks.title, priority: tasks.priority, status: tasks.status,
    percentComplete: tasks.percentComplete, startDate: tasks.startDate, dueDate: tasks.dueDate,
    createdAt: tasks.createdAt, completedAt: tasks.completedAt,
    assigneeId: tasks.assignedTo, assigneeName: assignee.name,
  }).from(tasks).leftJoin(assignee, eq(assignee.id, tasks.assignedTo));
  const rows = scope.employeeId ? await q.where(eq(tasks.assignedTo, scope.employeeId)) : await q;

  const records: TaskRecord[] = rows.map((r) => ({
    taskNo: r.taskNo, title: r.title, priority: r.priority, status: r.status,
    percentComplete: r.percentComplete, startDate: r.startDate, dueDate: r.dueDate,
    createdDate: todayISO(r.createdAt),
    completedDate: r.completedAt ? todayISO(r.completedAt) : null,
    assigneeId: r.assigneeId, assigneeName: r.assigneeName,
  }));

  let scopeLabel = "All employees";
  if (scope.employeeId) {
    const [u] = await db.select({ name: users.name }).from(users).where(eq(users.id, scope.employeeId)).limit(1);
    scopeLabel = u?.name ?? "Selected employee";
  }
  return buildReport({ type: params.type, tasks: records, range, today, scopeLabel });
}
