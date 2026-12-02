/** Pure notification rules (no DB, no server imports): safe for unit tests. */
import { isClosed, STATUS_LABEL, type TaskStatus } from "../domain";
import { daysUntilDue } from "../tasks";

export const NOTIFICATION_TYPES = [
  "ASSIGNED", "REASSIGNED", "STATUS_CHANGED", "COMPLETED", "COMMENT", "DUE_SOON", "OVERDUE",
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const NOTIFICATION_LABEL: Record<string, string> = {
  ASSIGNED: "Assignment", REASSIGNED: "Reassignment", STATUS_CHANGED: "Status change",
  COMPLETED: "Completed", COMMENT: "Comment", DUE_SOON: "Due soon", OVERDUE: "Overdue",
};

/** Reminder window: tasks due today up to this many days ahead. */
export const REMINDER_WINDOW_DAYS = 2;

/** Completion gets its own type; every other transition is a plain status change. */
export function statusChangeNotice(
  actorName: string, taskNo: string, to: TaskStatus,
): { type: NotificationType; message: string } {
  return to === "COMPLETED"
    ? { type: "COMPLETED", message: `${actorName} completed ${taskNo}` }
    : { type: "STATUS_CHANGED", message: `${actorName} moved ${taskNo} to ${STATUS_LABEL[to]}` };
}

export interface AssignmentNotice { userId: number; type: NotificationType; message: string }

/**
 * Who hears about an assignee change. Nobody is told about their own action.
 * New assignee: ASSIGNED when the task had no owner, otherwise REASSIGNED.
 * Previous assignee is told the task moved away from them.
 */
export function assignmentNotices(
  actor: { id: number; name: string },
  task: { taskNo: string; title: string },
  previous: number | null,
  next: number | null,
): AssignmentNotice[] {
  if (previous === next) return [];
  const out: AssignmentNotice[] = [];
  if (next != null && next !== actor.id) {
    out.push({
      userId: next, type: previous == null ? "ASSIGNED" : "REASSIGNED",
      message: `${actor.name} ${previous == null ? "assigned" : "reassigned"} you ${task.taskNo}: ${task.title}`,
    });
  }
  if (previous != null && previous !== actor.id) {
    out.push({
      userId: previous, type: "REASSIGNED",
      message: `${actor.name} reassigned ${task.taskNo}: ${task.title} to someone else`,
    });
  }
  return out;
}

export interface ReminderTask {
  id: number;
  taskNo: string;
  title: string;
  status: TaskStatus;
  dueDate: string | null;
  assignedTo: number | null;
  assignedBy: number | null;
}

export interface PlannedNotification {
  userId: number;
  type: "DUE_SOON" | "OVERDUE";
  taskId: number;
  message: string;
  dedupeKey: string;
}

/** DUE_SOON: once per task/user/due date. OVERDUE: once per task/user/day. */
export function reminderDedupeKey(
  type: "DUE_SOON" | "OVERDUE", taskId: number, userId: number, dueDate: string, today: string,
): string {
  return type === "DUE_SOON" ? `DUE_SOON:${taskId}:${userId}:${dueDate}` : `OVERDUE:${taskId}:${userId}:${today}`;
}

function dueText(days: number): string {
  return days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`;
}

/**
 * Picks the reminders to send for `today`. Closed, unassigned or undated tasks are
 * skipped. Assignees get due-soon and overdue notices; the creator is also told when
 * a task is overdue. Deterministic and idempotent via `dedupeKey`.
 */
export function selectReminders(
  taskList: readonly ReminderTask[], today: string, windowDays: number = REMINDER_WINDOW_DAYS,
): PlannedNotification[] {
  const out: PlannedNotification[] = [];
  for (const t of taskList) {
    if (!t.dueDate || isClosed(t.status) || t.assignedTo == null) continue;
    const days = daysUntilDue(t.dueDate, today);
    if (days == null) continue;
    if (days < 0) {
      const late = -days;
      const recipients = new Set([t.assignedTo, t.assignedBy].filter((x): x is number => x != null));
      for (const userId of recipients) {
        out.push({
          userId, type: "OVERDUE", taskId: t.id,
          message: `${t.taskNo} is overdue by ${late} ${late === 1 ? "day" : "days"}: ${t.title}`,
          dedupeKey: reminderDedupeKey("OVERDUE", t.id, userId, t.dueDate, today),
        });
      }
    } else if (days <= windowDays) {
      out.push({
        userId: t.assignedTo, type: "DUE_SOON", taskId: t.id,
        message: `${t.taskNo} is due ${dueText(days)}: ${t.title}`,
        dedupeKey: reminderDedupeKey("DUE_SOON", t.id, t.assignedTo, t.dueDate, today),
      });
    }
  }
  return out;
}

/** Drops planned items whose key already exists, and duplicates within the batch. */
export function dropExisting(planned: readonly PlannedNotification[], existingKeys: ReadonlySet<string>): PlannedNotification[] {
  const seen = new Set(existingKeys);
  return planned.filter((p) => (seen.has(p.dedupeKey) ? false : (seen.add(p.dedupeKey), true)));
}
