"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { tasks, users } from "@/db/schema";
import { hashPassword, requirePermission } from "./auth";
import { fail, succeed, toFailure, zodFieldErrors, type ActionState } from "./action-state";
import { notify, writeAudit } from "./server-helpers";
import {
  bulkAssignSchema, createUserSchema, resetPasswordSchema, updateUserSchema,
} from "./team/validation";
import { wouldRemoveLastAdmin } from "./team/workload";

function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } };
  return e?.code === "23505" || e?.cause?.code === "23505";
}

function refresh() {
  revalidatePath("/team");
  revalidatePath("/team/users");
}

export async function createUserAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const admin = await requirePermission("users:manage");
    const parsed = createUserSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return fail("Please fix the highlighted fields.", zodFieldErrors(parsed.error.issues));
    const v = parsed.data;
    const passwordHash = await hashPassword(v.password);
    try {
      await db.transaction(async (tx) => {
        const [row] = await tx.insert(users).values({ name: v.name, email: v.email, role: v.role, passwordHash })
          .returning({ id: users.id });
        await writeAudit(admin.id, "create", "user", row.id, { email: v.email, role: v.role }, tx);
      });
    } catch (err) {
      if (isUniqueViolation(err)) return fail("Please fix the highlighted fields.", { email: "That email is already in use" });
      throw err;
    }
    refresh();
    return succeed(`Added ${v.name}`);
  } catch (err) {
    return toFailure(err);
  }
}

export async function updateUserAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const admin = await requirePermission("users:manage");
    const parsed = updateUserSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return fail("Please fix the highlighted fields.", zodFieldErrors(parsed.error.issues));
    const v = parsed.data;
    try {
      const problem = await db.transaction(async (tx) => {
        const all = await tx.select({ id: users.id, role: users.role, active: users.active }).from(users).for("update");
        if (!all.some((u) => u.id === v.id)) return "User not found.";
        if (wouldRemoveLastAdmin(all, v.id, { role: v.role, active: v.active })) {
          return "You cannot demote or deactivate the last active admin.";
        }
        await tx.update(users).set({ name: v.name, email: v.email, role: v.role, active: v.active }).where(eq(users.id, v.id));
        await writeAudit(admin.id, "update", "user", v.id, { role: v.role, active: v.active }, tx);
        return null;
      });
      if (problem) return fail(problem);
    } catch (e) {
      if (isUniqueViolation(e)) return fail("Please fix the highlighted fields.", { email: "That email is already in use" });
      throw e;
    }
    refresh();
    revalidatePath(`/team/${v.id}`);
    return succeed("User updated");
  } catch (err) {
    return toFailure(err);
  }
}

export async function resetPasswordAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const admin = await requirePermission("users:manage");
    const parsed = resetPasswordSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return fail("Please fix the highlighted fields.", zodFieldErrors(parsed.error.issues));
    const passwordHash = await hashPassword(parsed.data.password);
    const res = await db.update(users).set({ passwordHash }).where(eq(users.id, parsed.data.id)).returning({ id: users.id });
    if (!res.length) return fail("User not found.");
    await writeAudit(admin.id, "reset-password", "user", parsed.data.id);
    return succeed("Password reset");
  } catch (err) {
    return toFailure(err);
  }
}

/** Assigns many tasks to one member (Admin/Manager). Skips closed tasks. */
export async function bulkAssignAction(assigneeId: number, taskIds: number[]): Promise<ActionState> {
  try {
    const user = await requirePermission("task:assign");
    const parsed = bulkAssignSchema.safeParse({ assigneeId, taskIds });
    if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid selection.");
    const ids = [...new Set(parsed.data.taskIds)];

    const [assignee] = await db.select({ id: users.id, name: users.name, role: users.role })
      .from(users).where(and(eq(users.id, parsed.data.assigneeId), eq(users.active, true))).limit(1);
    if (!assignee) return fail("Choose an active team member.");
    if (assignee.role === "VIEWER") return fail("Viewers are read-only and cannot be assigned tasks.");

    const changed = await db.transaction(async (tx) => {
      const rows = await tx.select({ id: tasks.id, taskNo: tasks.taskNo, status: tasks.status, assignedTo: tasks.assignedTo })
        .from(tasks).where(inArray(tasks.id, ids));
      const todo = rows.filter((r) => r.status !== "COMPLETED" && r.status !== "CANCELLED" && r.assignedTo !== assignee.id);
      if (!todo.length) return 0;
      await tx.update(tasks).set({ assignedTo: assignee.id, updatedAt: new Date() })
        .where(inArray(tasks.id, todo.map((t) => t.id)));
      await writeAudit(user.id, "bulk-assign", "task", null, { assigneeId: assignee.id, taskNos: todo.map((t) => t.taskNo) }, tx);
      if (assignee.id !== user.id) {
        const list = todo.map((t) => t.taskNo).join(", ");
        await notify(
          assignee.id, todo.every((t) => t.assignedTo != null) ? "REASSIGNED" : "ASSIGNED",
          todo.length === 1 ? `${user.name} assigned you ${list}` : `${user.name} assigned you ${todo.length} tasks: ${list}`,
          todo.length === 1 ? todo[0].id : null, tx,
        );
      }
      for (const t of todo) {
        if (t.assignedTo != null && t.assignedTo !== user.id && t.assignedTo !== assignee.id) {
          await notify(t.assignedTo, "REASSIGNED", `${user.name} reassigned ${t.taskNo} to someone else`, t.id, tx);
        }
      }
      return todo.length;
    });
    if (!changed) return fail("Nothing to assign: the selected tasks are closed or already assigned to them.");
    revalidatePath("/team");
    revalidatePath(`/team/${assignee.id}`);
    revalidatePath("/tasks");
    return succeed(`Assigned ${changed} ${changed === 1 ? "task" : "tasks"} to ${assignee.name}`);
  } catch (err) {
    return toFailure(err);
  }
}
