import { desc, eq, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { tasks, users } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { Card, PageHeader } from "@/components/ui";
import { TasksTable, type TaskRow } from "./tasks-table";

export const metadata = { title: "Tasks" };

export default async function TasksPage() {
  await requirePermission("tasks:view");
  const assignee = alias(users, "assignee");
  const rows: TaskRow[] = await db
    .select({
      id: tasks.id, taskNo: tasks.taskNo, title: tasks.title, priority: tasks.priority, status: tasks.status,
      percentComplete: tasks.percentComplete, dueDate: tasks.dueDate,
      assigneeName: sql<string | null>`${assignee.name}`,
    })
    .from(tasks)
    .leftJoin(assignee, eq(tasks.assignedTo, assignee.id))
    .orderBy(desc(tasks.createdAt));

  return (
    <>
      <PageHeader title="Tasks" description={`${rows.length} tasks`} />
      <Card><TasksTable rows={rows} /></Card>
    </>
  );
}
