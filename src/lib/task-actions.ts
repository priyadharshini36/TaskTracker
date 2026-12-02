"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { tasks, users } from "@/db/schema";
import { ForbiddenError, requirePermission } from "./auth";
import { can, canModifyTask } from "./domain";
import { fail, succeed, toFailure, zodFieldErrors, type ActionState } from "./action-state";
import { notify, nextTaskNo, writeAudit } from "./server-helpers";
import { assignmentNotices } from "./notifications/rules";
import { taskInputSchema } from "./tasks/validation";

export interface TaskActionState extends ActionState { taskId?: number }

function parse(formData: FormData) {
  return taskInputSchema.safeParse(Object.fromEntries(formData));
}

async function activeUserExists(id: number): Promise<boolean> {
  const [u] = await db.select({ id: users.id }).from(users).where(and(eq(users.id, id), eq(users.active, true))).limit(1);
  return !!u;
}

export async function createTaskAction(_prev: TaskActionState, formData: FormData): Promise<TaskActionState> {
  try {
    const user = await requirePermission("task:create");
    const parsed = parse(formData);
    if (!parsed.success) return fail("Please fix the highlighted fields.", zodFieldErrors(parsed.error.issues));
    const v = parsed.data;

    // Members may only create tasks for themselves.
    const assignedTo = can(user.role, "task:assign") ? v.assignedTo : user.id;
    if (assignedTo != null && !(await activeUserExists(assignedTo))) {
      return fail("Please fix the highlighted fields.", { assignedTo: "Choose an active user" });
    }

    const created = await db.transaction(async (tx) => {
      const taskNo = await nextTaskNo(tx);
      const [row] = await tx.insert(tasks).values({
        taskNo, title: v.title, description: v.description, priority: v.priority,
        percentComplete: v.percentComplete, startDate: v.startDate, dueDate: v.dueDate,
        assignedBy: user.id, assignedTo,
      }).returning({ id: tasks.id, taskNo: tasks.taskNo });
      await writeAudit(user.id, "create", "task", row.id, { taskNo }, tx);
      if (assignedTo && assignedTo !== user.id) {
        await notify(assignedTo, "ASSIGNED", `${user.name} assigned you ${taskNo}: ${v.title}`, row.id, tx);
      }
      return row;
    });
    revalidatePath("/tasks");
    return { ...succeed(`Created ${created.taskNo}`), taskId: created.id };
  } catch (err) {
    return toFailure(err);
  }
}

export async function updateTaskAction(_prev: TaskActionState, formData: FormData): Promise<TaskActionState> {
  try {
    const user = await requirePermission("tasks:view");
    const id = Number(formData.get("id"));
    if (!Number.isInteger(id) || id <= 0) return fail("Task not found.");
    const [existing] = await db.select().from(tasks).where(eq(tasks.id, id)).limit(1);
    if (!existing) return fail("Task not found.");
    if (!canModifyTask(user, existing)) throw new ForbiddenError("You can only edit tasks assigned to or created by you.");

    const parsed = parse(formData);
    if (!parsed.success) return fail("Please fix the highlighted fields.", zodFieldErrors(parsed.error.issues));
    const v = parsed.data;

    // Only roles with assign permission may change the assignee.
    let assignedTo = existing.assignedTo;
    if (can(user.role, "task:assign") && v.assignedTo !== existing.assignedTo) {
      if (v.assignedTo != null && !(await activeUserExists(v.assignedTo))) {
        return fail("Please fix the highlighted fields.", { assignedTo: "Choose an active user" });
      }
      assignedTo = v.assignedTo;
    }

    await db.transaction(async (tx) => {
      await tx.update(tasks).set({
        title: v.title, description: v.description, priority: v.priority,
        percentComplete: v.percentComplete, startDate: v.startDate, dueDate: v.dueDate,
        assignedTo, updatedAt: new Date(),
      }).where(eq(tasks.id, id));
      await writeAudit(user.id, "update", "task", id, { taskNo: existing.taskNo }, tx);
      for (const n of assignmentNotices(user, { taskNo: existing.taskNo, title: v.title }, existing.assignedTo, assignedTo)) {
        await notify(n.userId, n.type, n.message, id, tx);
      }
    });
    revalidatePath("/tasks");
    revalidatePath(`/tasks/${id}`);
    return { ...succeed(`Saved ${existing.taskNo}`), taskId: id };
  } catch (err) {
    return toFailure(err);
  }
}

export async function deleteTaskAction(taskId: number): Promise<ActionState> {
  try {
    const user = await requirePermission("task:delete");
    if (!Number.isInteger(taskId) || taskId <= 0) return fail("Task not found.");
    const [existing] = await db.select({ taskNo: tasks.taskNo }).from(tasks).where(eq(tasks.id, taskId)).limit(1);
    if (!existing) return fail("Task not found.");
    await db.transaction(async (tx) => {
      await tx.delete(tasks).where(eq(tasks.id, taskId));
      await writeAudit(user.id, "delete", "task", taskId, { taskNo: existing.taskNo }, tx);
    });
    revalidatePath("/tasks");
    return succeed(`Deleted ${existing.taskNo}`);
  } catch (err) {
    return toFailure(err);
  }
}
