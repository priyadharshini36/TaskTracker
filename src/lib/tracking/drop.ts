import { canTransition } from "../activity/status";
import type { Role, TaskStatus } from "../domain";

/** Whether `task` may be dragged into `to` by this role (shared transition rules + ownership). */
export function canDrop(role: Role, task: { status: TaskStatus; canEdit: boolean }, to: TaskStatus): boolean {
  return task.canEdit && task.status !== to && canTransition(role, task.status, to);
}
