export { isOverdue, isDueToday, todayISO, formatTaskNo } from "../domain";
export { taskInputSchema, type TaskInput } from "./validation";

/** Whole days from today to the due date (negative = late), or null with no due date. */
export function daysUntilDue(dueDate: string | null, today: string): number | null {
  if (!dueDate) return null;
  const a = Date.parse(`${dueDate}T00:00:00Z`);
  const b = Date.parse(`${today}T00:00:00Z`);
  return Math.round((a - b) / 86_400_000);
}
