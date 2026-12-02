"use server";

import { revalidatePath } from "next/cache";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { notifications } from "@/db/schema";
import { requireUser } from "./auth";
import { fail, succeed, toFailure, type ActionState } from "./action-state";

const idSchema = z.coerce.number().int().positive();

function refresh() {
  revalidatePath("/notifications");
  revalidatePath("/", "layout");
}

/** Marks one of the caller's own notifications read (others' ids are ignored). */
export async function markReadAction(id: number): Promise<ActionState> {
  try {
    const user = await requireUser();
    const parsed = idSchema.safeParse(id);
    if (!parsed.success) return fail("Notification not found.");
    await db.update(notifications).set({ read: true })
      .where(and(eq(notifications.id, parsed.data), eq(notifications.userId, user.id)));
    refresh();
    return succeed();
  } catch (err) {
    return toFailure(err);
  }
}

export async function markAllReadAction(): Promise<ActionState> {
  try {
    const user = await requireUser();
    await db.update(notifications).set({ read: true })
      .where(and(eq(notifications.userId, user.id), eq(notifications.read, false)));
    refresh();
    return succeed("All caught up");
  } catch (err) {
    return toFailure(err);
  }
}

export interface RecentNotification {
  id: number; type: string; message: string; taskId: number | null; read: boolean; createdAt: string;
}

/** Latest few notifications for the bell dropdown. */
export async function recentNotificationsAction(): Promise<RecentNotification[]> {
  const user = await requireUser();
  const rows = await db.select().from(notifications)
    .where(eq(notifications.userId, user.id)).orderBy(desc(notifications.createdAt)).limit(6);
  return rows.map((n) => ({
    id: n.id, type: n.type, message: n.message, taskId: n.taskId, read: n.read, createdAt: n.createdAt.toISOString(),
  }));
}
