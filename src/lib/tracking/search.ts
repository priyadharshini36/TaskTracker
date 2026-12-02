import "server-only";
import { and, asc, desc, eq, gte, ilike, inArray, lt, lte, notInArray, or, sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { tasks, users } from "@/db/schema";
import { canModifyTask, CLOSED_STATUSES, todayISO, type Role, type TaskPriority, type TaskStatus } from "../domain";
import { escapeLike, type SortKey, type TaskQuery } from "./query";

export interface TrackedTask {
  id: number;
  taskNo: string;
  title: string;
  priority: TaskPriority;
  status: TaskStatus;
  percentComplete: number;
  startDate: string | null;
  dueDate: string | null;
  updatedAt: Date;
  assignedToId: number | null;
  assignedToName: string | null;
  assignedById: number | null;
  assignedByName: string | null;
  canEdit: boolean;
}

const assignee = alias(users, "assignee");
const assigner = alias(users, "assigner");

function buildWhere(q: TaskQuery, userId: number, today: string): SQL | undefined {
  const c: (SQL | undefined)[] = [];
  if (q.q) {
    const like = `%${escapeLike(q.q)}%`;
    c.push(or(ilike(tasks.title, like), ilike(tasks.taskNo, like), ilike(tasks.description, like)));
  }
  if (q.status.length) c.push(inArray(tasks.status, q.status));
  if (q.priority.length) c.push(inArray(tasks.priority, q.priority));
  if (q.assignee) c.push(eq(tasks.assignedTo, q.assignee));
  if (q.by) c.push(eq(tasks.assignedBy, q.by));
  if (q.mine) c.push(eq(tasks.assignedTo, userId));
  if (q.overdue) c.push(and(lt(tasks.dueDate, today), notInArray(tasks.status, [...CLOSED_STATUSES])));
  if (q.dueToday) c.push(and(eq(tasks.dueDate, today), notInArray(tasks.status, [...CLOSED_STATUSES])));
  if (q.from) c.push(gte(tasks.dueDate, q.from));
  if (q.to) c.push(lte(tasks.dueDate, q.to));
  return and(...c);
}

const SORT_COLUMNS: Record<SortKey, SQL | AnyPgColumn> = {
  taskNo: tasks.taskNo,
  title: sql`lower(${tasks.title})`,
  assignedBy: sql`lower(${assigner.name})`,
  assignedTo: sql`lower(${assignee.name})`,
  start: tasks.startDate,
  due: tasks.dueDate,
  priority: tasks.priority,
  status: tasks.status,
  percent: tasks.percentComplete,
  updated: tasks.updatedAt,
};

function selectRows() {
  return db
    .select({
      id: tasks.id, taskNo: tasks.taskNo, title: tasks.title, priority: tasks.priority, status: tasks.status,
      percentComplete: tasks.percentComplete, startDate: tasks.startDate, dueDate: tasks.dueDate,
      updatedAt: tasks.updatedAt,
      assignedToId: tasks.assignedTo, assignedToName: assignee.name,
      assignedById: tasks.assignedBy, assignedByName: assigner.name,
    })
    .from(tasks)
    .leftJoin(assignee, eq(tasks.assignedTo, assignee.id))
    .leftJoin(assigner, eq(tasks.assignedBy, assigner.id));
}

type Viewer = { id: number; role: Role };
type RawRow = Omit<TrackedTask, "canEdit">;

function withPerms(rows: RawRow[], user: Viewer): TrackedTask[] {
  return rows.map((r) => ({
    ...r,
    canEdit: canModifyTask(user, { assignedTo: r.assignedToId, assignedBy: r.assignedById }),
  }));
}

/** Server-side filtered, sorted, paginated page of tasks (table / list views). */
export async function searchTasks(q: TaskQuery, user: Viewer, today = todayISO()) {
  const where = buildWhere(q, user.id, today);
  const [{ total }] = await db.select({ total: sql<number>`count(*)::int` }).from(tasks).where(where);
  const pageCount = Math.max(1, Math.ceil(total / q.pageSize));
  const page = Math.min(q.page, pageCount);
  const col = SORT_COLUMNS[q.sort];
  const order = q.dir === "asc" ? asc(col) : desc(col);
  // Nulls last in both directions, id as a stable tiebreaker.
  const rows = await selectRows()
    .where(where)
    .orderBy(sql`${col} is null`, order, desc(tasks.id))
    .limit(q.pageSize)
    .offset((page - 1) * q.pageSize);
  return { rows: withPerms(rows, user), total, page, pageCount };
}

export const BOARD_LIMIT = 500;

/** All tasks matching the filters for the kanban board (capped). */
export async function searchBoardTasks(q: TaskQuery, user: Viewer, today = todayISO()) {
  const rows = await selectRows()
    .where(buildWhere(q, user.id, today))
    .orderBy(desc(tasks.updatedAt))
    .limit(BOARD_LIMIT + 1);
  return { rows: withPerms(rows.slice(0, BOARD_LIMIT), user), truncated: rows.length > BOARD_LIMIT };
}

/** Tasks due within [start, end] that match the filters (explicit due-date range is ignored). */
export async function searchCalendarTasks(q: TaskQuery, user: Viewer, start: string, end: string, today = todayISO()) {
  const where = and(
    buildWhere({ ...q, from: null, to: null }, user.id, today),
    gte(tasks.dueDate, start), lte(tasks.dueDate, end),
  );
  const rows = await selectRows().where(where).orderBy(asc(tasks.dueDate), asc(tasks.taskNo)).limit(2000);
  return withPerms(rows, user);
}

export async function listPeople() {
  return db.select({ id: users.id, name: users.name }).from(users).where(eq(users.active, true)).orderBy(users.name);
}
