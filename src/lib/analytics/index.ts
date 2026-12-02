import "server-only";
import { and, eq, gte, notInArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { tasks, users } from "@/db/schema";
import { CLOSED_STATUSES, STATUSES, type TaskStatus } from "../domain";
import { bucketCounts, recentBuckets, TREND_WINDOW, type TrendPoint } from "./buckets";

export interface DashboardCounts {
  total: number; pending: number; inProgress: number; completed: number;
  overdue: number; dueToday: number; assignedToMe: number;
}

/** All headline counts in one aggregate query. */
export async function getDashboardCounts(userId: number, today: string): Promise<DashboardCounts> {
  const open = notInArray(tasks.status, [...CLOSED_STATUSES]);
  const [r] = await db.select({
    total: sql<number>`count(*)::int`,
    pending: sql<number>`count(*) filter (where ${tasks.status} = 'NOT_STARTED')::int`,
    inProgress: sql<number>`count(*) filter (where ${tasks.status} = 'IN_PROGRESS')::int`,
    completed: sql<number>`count(*) filter (where ${tasks.status} = 'COMPLETED')::int`,
    overdue: sql<number>`count(*) filter (where ${tasks.dueDate} < ${today} and ${open})::int`,
    dueToday: sql<number>`count(*) filter (where ${tasks.dueDate} = ${today} and ${open})::int`,
    assignedToMe: sql<number>`count(*) filter (where ${tasks.assignedTo} = ${userId})::int`,
  }).from(tasks);
  return r ?? { total: 0, pending: 0, inProgress: 0, completed: 0, overdue: 0, dueToday: 0, assignedToMe: 0 };
}

export async function getStatusDistribution(): Promise<{ status: TaskStatus; count: number }[]> {
  const rows = await db.select({ status: tasks.status, count: sql<number>`count(*)::int` }).from(tasks).groupBy(tasks.status);
  const map = new Map(rows.map((r) => [r.status as TaskStatus, r.count]));
  return STATUSES.map((status) => ({ status, count: map.get(status) ?? 0 }));
}

/** Completions per week and per month; grouped by day in SQL, bucketed by pure code. */
export async function getCompletionTrends(today: string): Promise<Record<"week" | "month", TrendPoint[]>> {
  const earliest = [
    recentBuckets(today, "week", TREND_WINDOW.week)[0].key,
    recentBuckets(today, "month", TREND_WINDOW.month)[0].key,
  ].sort()[0];
  const rows = await db.select({
    day: sql<string>`to_char(${tasks.completedAt}, 'YYYY-MM-DD')`,
    count: sql<number>`count(*)::int`,
  }).from(tasks)
    .where(and(eq(tasks.status, "COMPLETED"), gte(tasks.completedAt, sql`${earliest}::date`)))
    .groupBy(sql`1`);
  return {
    week: bucketCounts(rows, today, "week", TREND_WINDOW.week),
    month: bucketCounts(rows, today, "month", TREND_WINDOW.month),
  };
}

export interface MemberPerformance { id: number; name: string; completed: number; open: number; overdue: number }

export async function getMemberPerformance(today: string): Promise<MemberPerformance[]> {
  const open = notInArray(tasks.status, [...CLOSED_STATUSES]);
  return db.select({
    id: users.id, name: users.name,
    completed: sql<number>`count(*) filter (where ${tasks.status} = 'COMPLETED')::int`,
    open: sql<number>`count(*) filter (where ${open})::int`,
    overdue: sql<number>`count(*) filter (where ${tasks.dueDate} < ${today} and ${open})::int`,
  }).from(users)
    .innerJoin(tasks, eq(tasks.assignedTo, users.id))
    .where(eq(users.active, true))
    .groupBy(users.id, users.name)
    .orderBy(sql`count(*) desc`)
    .limit(12);
}
