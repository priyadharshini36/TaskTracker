/** DB helpers shared by every module: task numbering, audit log, notifications. */
import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { auditLog, notifications } from "@/db/schema";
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

export async function notify(
  userId: number,
  type: string,
  message: string,
  taskId: number | null = null,
  executor: Executor = db,
): Promise<void> {
  await executor.insert(notifications).values({ userId, type, message, taskId });
}
