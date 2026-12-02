import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { asc, desc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { ArrowLeft } from "lucide-react";
import { db } from "@/db";
import { taskAttachments, taskComments, tasks, taskStatusHistory, users } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { can, canModifyTask, isClosed } from "@/lib/domain";
import { daysUntilDue, isDueToday, isOverdue, todayISO } from "@/lib/tasks";
import { Badge, Card, CardHeader, OverdueBadge, PageHeader, PriorityBadge, ProgressBar, StatusBadge } from "@/components/ui";
import { TaskFormButton } from "@/components/task-form";
import { DeleteTaskButton } from "@/components/delete-task-button";
import { Attachments, Comments, StatusPanel, StatusTimeline } from "@/components/activity/task-activity";

export const metadata = { title: "Task" };

export default async function TaskDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("tasks:view");
  const { id: raw } = await params;
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) notFound();

  const assignee = alias(users, "assignee");
  const creator = alias(users, "creator");
  const [t] = await db
    .select({ task: tasks, assigneeName: assignee.name, creatorName: creator.name })
    .from(tasks)
    .leftJoin(assignee, eq(tasks.assignedTo, assignee.id))
    .leftJoin(creator, eq(tasks.assignedBy, creator.id))
    .where(eq(tasks.id, id))
    .limit(1);
  if (!t) notFound();
  const task = t.task;

  const canEdit = canModifyTask(user, task);
  const canAssign = can(user.role, "task:assign");
  const canDelete = can(user.role, "task:delete");
  const assignees = canEdit
    ? await db.select({ id: users.id, name: users.name }).from(users).where(eq(users.active, true)).orderBy(users.name)
    : [];

  const actor = alias(users, "actor");
  const history = await db
    .select({ id: taskStatusHistory.id, fromStatus: taskStatusHistory.fromStatus, toStatus: taskStatusHistory.toStatus,
      by: actor.name, note: taskStatusHistory.note, at: taskStatusHistory.at })
    .from(taskStatusHistory).leftJoin(actor, eq(taskStatusHistory.changedBy, actor.id))
    .where(eq(taskStatusHistory.taskId, id)).orderBy(desc(taskStatusHistory.at), desc(taskStatusHistory.id));
  const commenter = alias(users, "commenter");
  const comments = await db
    .select({ id: taskComments.id, authorId: taskComments.authorId, author: commenter.name, body: taskComments.body, at: taskComments.createdAt })
    .from(taskComments).leftJoin(commenter, eq(taskComments.authorId, commenter.id))
    .where(eq(taskComments.taskId, id)).orderBy(asc(taskComments.createdAt));
  const uploader = alias(users, "uploader");
  const files = await db
    .select({ id: taskAttachments.id, fileName: taskAttachments.fileName, size: taskAttachments.size, mime: taskAttachments.mime,
      uploaderId: taskAttachments.uploader, uploader: uploader.name, at: taskAttachments.createdAt })
    .from(taskAttachments).leftJoin(uploader, eq(taskAttachments.uploader, uploader.id))
    .where(eq(taskAttachments.taskId, id)).orderBy(desc(taskAttachments.createdAt));
  const canModerate = can(user.role, "task:edit-any");

  const today = todayISO();
  const days = daysUntilDue(task.dueDate, today);
  const open = !isClosed(task.status);

  return (
    <>
      <Link href="/tasks" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-text">
        <ArrowLeft className="size-4" /> All tasks
      </Link>
      <PageHeader
        title={`${task.taskNo}  ${task.title}`}
        actions={
          <>
            {canEdit ? (
              <TaskFormButton assignees={assignees} canAssign={canAssign} selfId={user.id}
                task={{
                  id: task.id, title: task.title, description: task.description, priority: task.priority,
                  startDate: task.startDate, dueDate: task.dueDate, assignedTo: task.assignedTo,
                  percentComplete: task.percentComplete,
                }} />
            ) : null}
            {canDelete ? <DeleteTaskButton taskId={task.id} taskNo={task.taskNo} /> : null}
          </>
        }
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Description" />
          <div className="whitespace-pre-wrap px-5 py-4 text-sm">
            {task.description || <span className="text-muted">No description provided.</span>}
          </div>
        </Card>
        <Card>
          <CardHeader title="Details" />
          <dl className="space-y-3 px-5 py-4 text-sm">
            <Row label="Status"><StatusBadge status={task.status} /></Row>
            <Row label="Priority"><PriorityBadge priority={task.priority} /></Row>
            <Row label="Progress"><ProgressBar value={task.percentComplete} className="w-40" /></Row>
            <Row label="Assignee">{t.assigneeName ?? <span className="text-muted">Unassigned</span>}</Row>
            <Row label="Created by">{t.creatorName ?? <span className="text-muted">Unknown</span>}</Row>
            <Row label="Start date">{task.startDate ?? <span className="text-muted">Not set</span>}</Row>
            <Row label="Due date">
              <span className="flex items-center justify-end gap-2">
                {task.dueDate ?? <span className="text-muted">Not set</span>}
                {isOverdue(task, today) ? <OverdueBadge /> : isDueToday(task, today) ? <Badge tone="warning">Due today</Badge> : null}
              </span>
              {days != null && open && days > 0 ? (
                <span className="text-xs text-muted">in {days} day{days === 1 ? "" : "s"}</span>
              ) : null}
            </Row>
            <Row label="Created">{task.createdAt.toLocaleString()}</Row>
            <Row label="Updated">{task.updatedAt.toLocaleString()}</Row>
            {task.completedAt ? <Row label="Completed">{task.completedAt.toLocaleString()}</Row> : null}
          </dl>
        </Card>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Comments taskId={task.id} userId={user.id} canModerate={canModerate} canComment={can(user.role, "task:comment")}
            items={comments.map((c) => ({ ...c, at: c.at.toISOString() }))} />
          <Attachments taskId={task.id} userId={user.id} canModerate={canModerate} canUpload={canEdit}
            items={files.map((f) => ({ ...f, at: f.at.toISOString() }))} />
        </div>
        <div className="space-y-4">
          <StatusPanel taskId={task.id} status={task.status} percent={task.percentComplete} role={user.role} canEdit={canEdit} />
          <StatusTimeline items={history.map((h) => ({ ...h, at: h.at.toISOString() }))} />
        </div>
      </div>
    </>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  );
}
