import { describe, expect, it } from "vitest";
import {
  assignmentNotices, dropExisting, reminderDedupeKey, selectReminders, statusChangeNotice, type ReminderTask,
} from "../src/lib/notifications/rules";

const today = "2026-06-15";
const t = (o: Partial<ReminderTask>): ReminderTask => ({
  id: 1, taskNo: "TSK-0001", title: "Do it", status: "IN_PROGRESS", dueDate: "2026-06-16", assignedTo: 5, assignedBy: 2, ...o,
});

describe("selectReminders", () => {
  it("flags tasks due today, tomorrow and in 2 days but not 3", () => {
    const r = selectReminders([
      t({ id: 1, dueDate: "2026-06-15" }), t({ id: 2, dueDate: "2026-06-16" }),
      t({ id: 3, dueDate: "2026-06-17" }), t({ id: 4, dueDate: "2026-06-18" }),
    ], today);
    expect(r.map((x) => [x.taskId, x.type])).toEqual([[1, "DUE_SOON"], [2, "DUE_SOON"], [3, "DUE_SOON"]]);
    expect(r[0].message).toContain("due today");
    expect(r[1].message).toContain("tomorrow");
  });
  it("notifies assignee and creator on overdue, once each", () => {
    const r = selectReminders([t({ dueDate: "2026-06-13" })], today);
    expect(r.map((x) => [x.userId, x.type])).toEqual([[5, "OVERDUE"], [2, "OVERDUE"]]);
    expect(r[0].message).toContain("2 days");
    expect(selectReminders([t({ dueDate: "2026-06-13", assignedBy: 5 })], today)).toHaveLength(1);
  });
  it("skips closed, undated and unassigned tasks", () => {
    expect(selectReminders([
      t({ status: "COMPLETED" }), t({ status: "CANCELLED", dueDate: "2026-06-01" }),
      t({ dueDate: null }), t({ assignedTo: null }),
    ], today)).toEqual([]);
  });
});

describe("dedupe", () => {
  it("due-soon key is stable across days; overdue key changes daily", () => {
    expect(reminderDedupeKey("DUE_SOON", 1, 5, "2026-06-16", "2026-06-15"))
      .toBe(reminderDedupeKey("DUE_SOON", 1, 5, "2026-06-16", "2026-06-16"));
    expect(reminderDedupeKey("OVERDUE", 1, 5, "2026-06-13", "2026-06-15"))
      .not.toBe(reminderDedupeKey("OVERDUE", 1, 5, "2026-06-13", "2026-06-16"));
  });
  it("a second run with the first run keys yields nothing (idempotent)", () => {
    const planned = selectReminders([t({}), t({ id: 2, dueDate: "2026-06-10" })], today);
    const first = dropExisting(planned, new Set());
    expect(first).toHaveLength(planned.length);
    expect(dropExisting(planned, new Set(first.map((p) => p.dedupeKey)))).toEqual([]);
  });
  it("drops in-batch duplicates", () => {
    const p = selectReminders([t({})], today)[0];
    expect(dropExisting([p, p], new Set())).toHaveLength(1);
  });
});

describe("event notices", () => {
  it("completion has its own type", () => {
    expect(statusChangeNotice("Ann", "TSK-0001", "COMPLETED").type).toBe("COMPLETED");
    expect(statusChangeNotice("Ann", "TSK-0001", "ON_HOLD")).toEqual({ type: "STATUS_CHANGED", message: "Ann moved TSK-0001 to On hold" });
  });
  const actor = { id: 1, name: "Ann" };
  const task = { taskNo: "TSK-0001", title: "X" };
  it("assignment vs reassignment", () => {
    expect(assignmentNotices(actor, task, null, 5).map((n) => [n.userId, n.type])).toEqual([[5, "ASSIGNED"]]);
    expect(assignmentNotices(actor, task, 4, 5).map((n) => [n.userId, n.type])).toEqual([[5, "REASSIGNED"], [4, "REASSIGNED"]]);
  });
  it("never notifies the actor and ignores no-op changes", () => {
    expect(assignmentNotices(actor, task, 4, 1).map((n) => n.userId)).toEqual([4]);
    expect(assignmentNotices(actor, task, 5, 5)).toEqual([]);
  });
});
