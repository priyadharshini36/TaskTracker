/** DB helpers shared by every module: task numbering, audit log, notifications. */
import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { eq } from "drizzle-orm";
import { auditLog, notifications, users } from "@/db/schema";
import { sendEmail, smtpConfigured } from "./notifications/email";
import { formatTaskNo } from "./domain";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Executor = typeof db | Tx;

/** Next TSK-#### number from the Postgres sequence (gap-safe under concurrency). */
export async function nextTaskNo(executor: Executor = db): Promise<string> {
  const res = await executor.execute(sql`select nextval('task_no_seq') as n`);
  return formatTaskNo(Number((res.rows[0] as { n: string | number }).n));
}

export async function writeAudit(
  userId: number | null,
  action: string,
  entity: string,
  entityId: string | number | null,
  detail?: Record<string, unknown>,
  executor: Executor = db,
): Promise<void> {
  await executor.insert(auditLog).values({
    userId, action, entity, entityId: entityId == null ? null : String(entityId), detail: detail ?? null,
  });
}

/**
 * Creates an in-app notification (inside the caller's transaction when given one) and,
 * when SMTP is configured, emails the user after a short delay so the transaction has
 * normally committed. Email problems never affect the caller.
 */
export async function notify(
  userId: number,
  type: string,
  message: string,
  taskId: number | null = null,
  executor: Executor = db,
): Promise<void> {
  await executor.insert(notifications).values({ userId, type, message, taskId });
  if (smtpConfigured()) setTimeout(() => void emailUser(userId, message), 1500);
}

async function emailUser(userId: number, message: string): Promise<void> {
  try {
    const [u] = await db.select({ email: users.email, active: users.active }).from(users).where(eq(users.id, userId)).limit(1);
    if (u?.active) await sendEmail(u.email, "Task Tracker update", message);
  } catch (err) {
    console.error("notification email lookup failed", err);
  }
}
