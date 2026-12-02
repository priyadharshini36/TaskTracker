import "server-only";
import { and, asc, desc, eq, isNull, ne, notInArray, or } from "drizzle-orm";
import { db } from "@/db";
import { tasks, users } from "@/db/schema";
import { todayISO } from "../domain";
import { aggregateWorkload, emptyWorkload, type Workload } from "./workload";

export interface TeamMember {
  id: number; name: string; email: string; role: "ADMIN" | "MANAGER" | "MEMBER" | "VIEWER";
  active: boolean; workload: Workload;
}

const userCols = {
  id: users.id, name: users.name, email: users.email, role: users.role, active: users.active, createdAt: users.createdAt,
};

export async function listAllUsers() {
  return db.select(userCols).from(users).orderBy(asc(users.name));
}

export async function getTeamWorkload(includeInactive = false): Promise<TeamMember[]> {
  const people = (await listAllUsers()).filter((u) => includeInactive || u.active);
  const rows = await db.select({
    assignedTo: tasks.assignedTo, status: tasks.status, dueDate: tasks.dueDate, percentComplete: tasks.percentComplete,
  }).from(tasks);
  const map = aggregateWorkload(people.map((p) => p.id), rows, todayISO());
  return people.map((p) => ({ ...p, workload: map.get(p.id) ?? emptyWorkload() }));
}

export async function getMember(id: number) {
  const [u] = await db.select(userCols).from(users).where(eq(users.id, id)).limit(1);
  return u ?? null;
}

export async function getMemberTasks(id: number) {
  return db.select({
    id: tasks.id, taskNo: tasks.taskNo, title: tasks.title, priority: tasks.priority, status: tasks.status,
    percentComplete: tasks.percentComplete, dueDate: tasks.dueDate,
  }).from(tasks).where(eq(tasks.assignedTo, id)).orderBy(asc(tasks.dueDate), desc(tasks.id));
}

/** Open tasks not already assigned to `id`: candidates for bulk assignment. */
export async function getAssignableTasks(id: number) {
  return db.select({
    id: tasks.id, taskNo: tasks.taskNo, title: tasks.title, priority: tasks.priority, dueDate: tasks.dueDate,
    assignedTo: tasks.assignedTo,
  }).from(tasks)
    .where(and(notInArray(tasks.status, ["COMPLETED", "CANCELLED"]), or(isNull(tasks.assignedTo), ne(tasks.assignedTo, id))))
    .orderBy(asc(tasks.dueDate), desc(tasks.id)).limit(300);
}
