/**
 * Seeds demo data: 1 admin, 1 manager, 4 members, 1 viewer and ~24 tasks covering
 * every status and priority, including overdue and due-today ones.
 *
 *   npm run db:seed            (skips when users already exist)
 *   npm run db:seed -- --reset (wipes all task data and reseeds)
 */
import "dotenv/config";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { sql } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { addDays, format } from "date-fns";
import * as s from "../src/db/schema";
import { formatTaskNo, type Role, type TaskPriority, type TaskStatus } from "../src/lib/domain";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/tasktracker",
});
const db = drizzle(pool);

const day = (offset: number) => format(addDays(new Date(), offset), "yyyy-MM-dd");

async function main() {
  const reset = process.argv.includes("--reset");
  if (reset) {
    await db.execute(sql`truncate table audit_log, notifications, task_attachments, task_comments, task_status_history, tasks, users restart identity cascade`);
    await db.execute(sql`alter sequence task_no_seq restart with 1`);
  } else {
    const existing = await db.select({ id: s.users.id }).from(s.users).limit(1);
    if (existing.length) {
      console.log("Users already exist - nothing seeded (use --reset to wipe and reseed).");
      return;
    }
  }

  const password = process.env.SEED_DEFAULT_PASSWORD ?? "ChangeMe#2026";
  const passwordHash = await bcrypt.hash(password, 10);
  const people: { name: string; email: string; role: Role }[] = [
    { name: "Alex Admin", email: "admin@example.com", role: "ADMIN" },
    { name: "Morgan Manager", email: "manager@example.com", role: "MANAGER" },
    { name: "Priya Patel", email: "priya@example.com", role: "MEMBER" },
    { name: "Jordan Lee", email: "jordan@example.com", role: "MEMBER" },
    { name: "Sam Rivera", email: "sam@example.com", role: "MEMBER" },
    { name: "Taylor Chen", email: "taylor@example.com", role: "MEMBER" },
    { name: "Val Viewer", email: "viewer@example.com", role: "VIEWER" },
  ];
  const inserted = await db.insert(s.users).values(people.map((p) => ({ ...p, passwordHash }))).returning();
  const byEmail = Object.fromEntries(inserted.map((u) => [u.email, u.id]));
  const mgr = byEmail["manager@example.com"];
  const members = [byEmail["priya@example.com"], byEmail["jordan@example.com"], byEmail["sam@example.com"], byEmail["taylor@example.com"]];

  type Seed = [string, TaskPriority, TaskStatus, number, number | null, number | null];
  // title, priority, status, percent, startOffset, dueOffset
  const seeds: Seed[] = [
    ["Prepare Q4 infrastructure report", "HIGH", "IN_PROGRESS", 60, -10, 3],
    ["Renew SSL certificates", "CRITICAL", "NOT_STARTED", 0, -2, -3],
    ["Patch database servers", "CRITICAL", "IN_PROGRESS", 40, -7, -1],
    ["Update onboarding checklist", "LOW", "NOT_STARTED", 0, 0, 14],
    ["Review vendor contract", "MEDIUM", "PENDING_REVIEW", 100, -14, 2],
    ["Migrate legacy reports to new BI tool", "HIGH", "ON_HOLD", 25, -30, 20],
    ["Fix login timeout bug", "HIGH", "COMPLETED", 100, -12, -4],
    ["Archive 2024 project folders", "LOW", "COMPLETED", 100, -20, -9],
    ["Evaluate monitoring vendors", "MEDIUM", "CANCELLED", 15, -25, -10],
    ["Team retro action items", "MEDIUM", "IN_PROGRESS", 50, -3, 0],
    ["Send weekly status email", "LOW", "NOT_STARTED", 0, 0, 0],
    ["Security awareness training", "MEDIUM", "NOT_STARTED", 0, 1, 10],
    ["Backup restore drill", "HIGH", "IN_PROGRESS", 30, -5, 5],
    ["Draft DR runbook", "HIGH", "PENDING_REVIEW", 100, -9, -2],
    ["Clean up stale user accounts", "LOW", "IN_PROGRESS", 70, -6, 7],
    ["Budget forecast for FY27", "CRITICAL", "NOT_STARTED", 0, 2, 21],
    ["Upgrade staging cluster", "MEDIUM", "ON_HOLD", 10, -15, -5],
    ["Customer escalation follow-up", "CRITICAL", "IN_PROGRESS", 80, -2, 0],
    ["Publish API documentation", "MEDIUM", "COMPLETED", 100, -18, -6],
    ["Rotate service credentials", "HIGH", "NOT_STARTED", 0, 0, 1],
    ["Plan offsite agenda", "LOW", "NOT_STARTED", 0, 3, 30],
    ["Performance test checkout flow", "HIGH", "IN_PROGRESS", 35, -4, 6],
    ["Inventory laptop fleet", "MEDIUM", "PENDING_REVIEW", 100, -11, 1],
    ["Close out expired licences", "LOW", "COMPLETED", 100, -8, -3],
  ];

  let n = 0;
  for (const [title, priority, status, pct, startOff, dueOff] of seeds) {
    n++;
    const assignee = members[n % members.length];
    const created = addDays(new Date(), startOff ?? 0);
    const completedAt = status === "COMPLETED" ? addDays(new Date(), Math.min(dueOff ?? 0, 0)) : null;
    const [task] = await db.insert(s.tasks).values({
      taskNo: formatTaskNo(n),
      title,
      description: `Seeded sample task: ${title.toLowerCase()}.`,
      priority, status,
      percentComplete: status === "COMPLETED" ? 100 : pct,
      startDate: startOff == null ? null : day(startOff),
      dueDate: dueOff == null ? null : day(dueOff),
      assignedBy: mgr, assignedTo: assignee,
      createdAt: created, updatedAt: new Date(), completedAt,
    }).returning();

    await db.insert(s.taskStatusHistory).values({ taskId: task.id, fromStatus: null, toStatus: "NOT_STARTED", changedBy: mgr, at: created, note: "Task created" });
    if (status !== "NOT_STARTED") {
      await db.insert(s.taskStatusHistory).values({ taskId: task.id, fromStatus: "NOT_STARTED", toStatus: status, changedBy: assignee, note: null });
    }
    if (n % 3 === 0) {
      await db.insert(s.taskComments).values({ taskId: task.id, authorId: assignee, body: "Picked this up - will post updates here." });
    }
    await db.insert(s.notifications).values({ userId: assignee, type: "ASSIGNED", taskId: task.id, message: `You were assigned ${formatTaskNo(n)}: ${title}`, read: n % 2 === 0 });
  }

  await db.execute(sql`select setval('task_no_seq', ${n})`);
  await db.insert(s.auditLog).values({ userId: null, action: "seed", entity: "system", detail: { tasks: n, users: inserted.length } });
  console.log(`Seeded ${inserted.length} users and ${n} tasks. Demo logins: admin@example.com, manager@example.com, priya@example.com, viewer@example.com (password from SEED_DEFAULT_PASSWORD).`);
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => pool.end());
