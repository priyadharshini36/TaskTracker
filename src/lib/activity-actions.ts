"use server";

import { revalidatePath } from "next/cache";
import { count, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { taskAttachments, taskComments, tasks, taskStatusHistory } from "@/db/schema";
import { ForbiddenError, requirePermission, type SessionUser } from "./auth";
import { can, canModifyTask, STATUSES, STATUS_LABEL, type TaskStatus } from "./domain";
import { fail, succeed, toFailure, zodFieldErrors, type ActionState } from "./action-state";
import { notify, writeAudit } from "./server-helpers";
import { statusChangeNotice } from "./notifications/rules";
import { canTransition, planStatusChange, statusForProgress } from "./activity/status";
import { MAX_ATTACHMENTS_PER_TASK, MAX_ATTACHMENT_BYTES, validateAttachment } from "./activity/attachments";
import { getStorage } from "./storage";

type Task = typeof tasks.$inferSelect;
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const idSchema = z.coerce.number().int().positive();

function refresh(taskId: number) {
  revalidatePath("/tasks");
  revalidatePath(`/tasks/${taskId}`);
  revalidatePath("/board");
  revalidatePath("/");
}

async function loadTask(taskId: unknown): Promise<Task | null> {
  const id = idSchema.safeParse(taskId);
  if (!id.success) return null;
  const [t] = await db.select().from(tasks).where(eq(tasks.id, id.data)).limit(1);
  return t ?? null;
}

/** Tell assignee/creator (except the actor) about a change. */
async function notifyStakeholders(tx: Tx, task: Task, actor: SessionUser, type: string, message: string) {
  const ids = new Set([task.assignedTo, task.assignedBy].filter((x): x is number => x != null && x !== actor.id));
  for (const uid of ids) await notify(uid, type, message, task.id, tx);
}

/**
 * Transactional status change used by the detail page, list quick-edit and any
 * other module (e.g. kanban drag/drop). Writes the history row, completed_at and
 * percent in the same transaction. The row is locked to serialise concurrent changes.
 * Not a server action itself: callers must authenticate and pass the user.
 */
async function applyStatusChange(
  user: SessionUser, taskId: number, to: TaskStatus, note?: string | null,
): Promise<ActionState> {
  const result = await db.transaction(async (tx): Promise<ActionState> => {
    const [task] = await tx.select().from(tasks).where(eq(tasks.id, taskId)).for("update").limit(1);
    if (!task) return fail("Task not found.");
    if (!canModifyTask(user, task)) throw new ForbiddenError("You can only change the status of tasks assigned to or created by you.");
    if (task.status === to) return fail(`Task is already ${STATUS_LABEL[to].toLowerCase()}.`);
    if (!canTransition(user.role, task.status, to)) {
      return fail(`Cannot move from ${STATUS_LABEL[task.status]} to ${STATUS_LABEL[to]}.`);
    }
    const plan = planStatusChange(task.status, to, task.percentComplete);
    const now = new Date();
    await tx.update(tasks).set({
      status: plan.status,
      percentComplete: plan.percentComplete,
      completedAt: plan.completedAt === "set" ? now : plan.completedAt === "clear" ? null : task.completedAt,
      updatedAt: now,
    }).where(eq(tasks.id, taskId));
    await tx.insert(taskStatusHistory).values({
      taskId, fromStatus: task.status, toStatus: to, changedBy: user.id, note: note?.trim() || null, at: now,
    });
    await writeAudit(user.id, "status_change", "task", taskId, { taskNo: task.taskNo, from: task.status, to }, tx);
    const notice = statusChangeNotice(user.name, task.taskNo, to);
    await notifyStakeholders(tx, task, user, notice.type, notice.message);
    return succeed(`${task.taskNo} is now ${STATUS_LABEL[to]}`);
  });
  if (result.ok) refresh(taskId);
  return result;
}

const statusSchema = z.object({
  taskId: idSchema,
  status: z.enum(STATUSES),
  note: z.string().trim().max(500).optional(),
});

/** Change a task's status (also usable by the kanban board for drag/drop). */
export async function changeStatusAction(input: { taskId: number; status: TaskStatus; note?: string }): Promise<ActionState> {
  try {
    const user = await requirePermission("tasks:view");
    const parsed = statusSchema.safeParse(input);
    if (!parsed.success) return fail("Invalid status change.", zodFieldErrors(parsed.error.issues));
    return await applyStatusChange(user, parsed.data.taskId, parsed.data.status, parsed.data.note);
  } catch (err) {
    return toFailure(err);
  }
}

const progressSchema = z.object({ taskId: idSchema, percent: z.coerce.number().int().min(0).max(100) });

export async function updateProgressAction(input: { taskId: number; percent: number }): Promise<ActionState> {
  try {
    const user = await requirePermission("tasks:view");
    const parsed = progressSchema.safeParse(input);
    if (!parsed.success) return fail("Progress must be a whole number from 0 to 100.");
    const { taskId, percent } = parsed.data;

    const result = await db.transaction(async (tx): Promise<ActionState> => {
      const [task] = await tx.select().from(tasks).where(eq(tasks.id, taskId)).for("update").limit(1);
      if (!task) return fail("Task not found.");
      if (!canModifyTask(user, task)) throw new ForbiddenError("You can only update progress on your own tasks.");
      if (task.status === "COMPLETED" || task.status === "CANCELLED") {
        return fail("Reopen the task before changing its progress.");
      }
      if (percent === task.percentComplete) return succeed("Progress unchanged");
      const next = statusForProgress(task.status, percent);
      const now = new Date();
      await tx.update(tasks).set({ percentComplete: percent, status: next, updatedAt: now }).where(eq(tasks.id, taskId));
      if (next !== task.status) {
        await tx.insert(taskStatusHistory).values({
          taskId, fromStatus: task.status, toStatus: next, changedBy: user.id, note: "Started (progress updated)", at: now,
        });
      }
      await writeAudit(user.id, "progress", "task", taskId, { taskNo: task.taskNo, from: task.percentComplete, to: percent }, tx);
      return succeed(`Progress set to ${percent}%`);
    });
    if (result.ok) refresh(taskId);
    return result;
  } catch (err) {
    return toFailure(err);
  }
}

// ───────────────────────────────────────────────────────────── comments

const commentSchema = z.object({
  taskId: idSchema,
  body: z.string().trim().min(1, "Write something first").max(4000, "Keep it under 4000 characters"),
});

export async function addCommentAction(input: { taskId: number; body: string }): Promise<ActionState> {
  try {
    const user = await requirePermission("task:comment");
    const parsed = commentSchema.safeParse(input);
    if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid comment.", zodFieldErrors(parsed.error.issues));
    const task = await loadTask(parsed.data.taskId);
    if (!task) return fail("Task not found.");
    await db.transaction(async (tx) => {
      await tx.insert(taskComments).values({ taskId: task.id, authorId: user.id, body: parsed.data.body });
      await notifyStakeholders(tx, task, user, "COMMENT", `${user.name} commented on ${task.taskNo}`);
    });
    refresh(task.id);
    return succeed("Comment added");
  } catch (err) {
    return toFailure(err);
  }
}

export async function deleteCommentAction(commentId: number): Promise<ActionState> {
  try {
    const user = await requirePermission("task:comment");
    const id = idSchema.safeParse(commentId);
    if (!id.success) return fail("Comment not found.");
    const [c] = await db.select().from(taskComments).where(eq(taskComments.id, id.data)).limit(1);
    if (!c) return fail("Comment not found.");
    if (c.authorId !== user.id && !can(user.role, "task:edit-any")) {
      throw new ForbiddenError("You can only delete your own comments.");
    }
    await db.delete(taskComments).where(eq(taskComments.id, c.id));
    refresh(c.taskId);
    return succeed("Comment deleted");
  } catch (err) {
    return toFailure(err);
  }
}

// ───────────────────────────────────────────────────────────── attachments

export async function uploadAttachmentAction(formData: FormData): Promise<ActionState> {
  let storedKey: string | null = null;
  try {
    const user = await requirePermission("tasks:view");
    const task = await loadTask(formData.get("taskId"));
    if (!task) return fail("Task not found.");
    if (!canModifyTask(user, task)) throw new ForbiddenError("You can only attach files to tasks assigned to or created by you.");

    const file = formData.get("file");
    if (!(file instanceof File)) return fail("Choose a file to upload.");
    const check = validateAttachment({ name: file.name, size: file.size });
    if (!check.ok) return fail(check.error);

    const [{ n }] = await db.select({ n: count() }).from(taskAttachments).where(eq(taskAttachments.taskId, task.id));
    if (n >= MAX_ATTACHMENTS_PER_TASK) return fail(`A task can have at most ${MAX_ATTACHMENTS_PER_TASK} attachments.`);

    const data = Buffer.from(await file.arrayBuffer());
    if (data.length === 0 || data.length > MAX_ATTACHMENT_BYTES) return fail("File size is not allowed.");
    const key = await getStorage().put(data);
    storedKey = key;
    await db.transaction(async (tx) => {
      await tx.insert(taskAttachments).values({
        taskId: task.id, fileName: check.fileName, size: data.length, mime: check.mime, storageKey: key, uploader: user.id,
      });
      await writeAudit(user.id, "attach", "task", task.id, { taskNo: task.taskNo, file: check.fileName }, tx);
    });
    refresh(task.id);
    return succeed(`Uploaded ${check.fileName}`);
  } catch (err) {
    if (storedKey) await getStorage().delete(storedKey).catch(() => undefined);
    return toFailure(err);
  }
}

export async function deleteAttachmentAction(attachmentId: number): Promise<ActionState> {
  try {
    const user = await requirePermission("tasks:view");
    const id = idSchema.safeParse(attachmentId);
    if (!id.success) return fail("Attachment not found.");
    const [a] = await db.select().from(taskAttachments).where(eq(taskAttachments.id, id.data)).limit(1);
    if (!a) return fail("Attachment not found.");
    const task = await loadTask(a.taskId);
    if (!task) return fail("Task not found.");
    const allowed = can(user.role, "task:edit-any") || (a.uploader === user.id && canModifyTask(user, task));
    if (!allowed) throw new ForbiddenError("You can only delete attachments you uploaded.");
    await db.transaction(async (tx) => {
      await tx.delete(taskAttachments).where(eq(taskAttachments.id, a.id));
      await writeAudit(user.id, "detach", "task", task.id, { taskNo: task.taskNo, file: a.fileName }, tx);
    });
    await getStorage().delete(a.storageKey).catch((e) => console.error("attachment cleanup failed", e));
    refresh(task.id);
    return succeed(`Deleted ${a.fileName}`);
  } catch (err) {
    return toFailure(err);
  }
}
