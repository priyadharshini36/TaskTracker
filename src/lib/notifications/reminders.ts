/** Idempotent reminder generator. Takes the db explicitly so scripts and routes can share it. */
import { and, inArray, isNotNull, lte, notInArray } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { addDays, format } from "date-fns";
import * as schema from "../../db/schema";
import { todayISO } from "../domain";
import { dropExisting, REMINDER_WINDOW_DAYS, selectReminders } from "./rules";
import { sendEmail, smtpConfigured } from "./email";

export interface ReminderResult { considered: number; created: number; skipped: number; emailed: number }

export async function generateReminders(
  db: NodePgDatabase<typeof schema>, now: Date = new Date(),
): Promise<ReminderResult> {
  const today = todayISO(now);
  const horizon = format(addDays(now, REMINDER_WINDOW_DAYS), "yyyy-MM-dd");
  const { tasks, notifications, users } = schema;

  const open = await db.select({
    id: tasks.id, taskNo: tasks.taskNo, title: tasks.title, status: tasks.status,
    dueDate: tasks.dueDate, assignedTo: tasks.assignedTo, assignedBy: tasks.assignedBy,
  }).from(tasks).where(and(
    isNotNull(tasks.dueDate), isNotNull(tasks.assignedTo),
    lte(tasks.dueDate, horizon), notInArray(tasks.status, ["COMPLETED", "CANCELLED"]),
  ));

  const planned = selectReminders(open, today);
  if (!planned.length) return { considered: 0, created: 0, skipped: 0, emailed: 0 };

  const keys = planned.map((p) => p.dedupeKey);
  const existing = await db.select({ k: notifications.dedupeKey }).from(notifications).where(inArray(notifications.dedupeKey, keys));
  const fresh = dropExisting(planned, new Set(existing.map((e) => e.k).filter((k): k is string => !!k)));

  let created = 0;
  const inserted: typeof fresh = [];
  for (const p of fresh) {
    // The unique index makes concurrent runs safe: losers insert nothing.
    const rows = await db.insert(notifications)
      .values({ userId: p.userId, type: p.type, taskId: p.taskId, message: p.message, dedupeKey: p.dedupeKey })
      .onConflictDoNothing().returning({ id: notifications.id });
    if (rows.length) { created++; inserted.push(p); }
  }

  let emailed = 0;
  if (smtpConfigured() && inserted.length) {
    const rows = await db.select({ id: users.id, email: users.email, active: users.active })
      .from(users).where(inArray(users.id, [...new Set(inserted.map((p) => p.userId))]));
    const byId = new Map(rows.map((u) => [u.id, u]));
    for (const p of inserted) {
      const u = byId.get(p.userId);
      if (u?.active && (await sendEmail(u.email, `Task Tracker: ${p.type === "OVERDUE" ? "overdue" : "due soon"}`, p.message))) emailed++;
    }
  }
  return { considered: planned.length, created, skipped: planned.length - created, emailed };
}
