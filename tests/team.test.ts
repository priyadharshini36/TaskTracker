import { describe, expect, it } from "vitest";
import { aggregateWorkload, sumWorkloads, summarizeTasks, wouldRemoveLastAdmin, type WorkloadTask } from "../src/lib/team/workload";
import { bulkAssignSchema, createUserSchema } from "../src/lib/team/validation";

const today = "2026-06-15";
const t = (o: Partial<WorkloadTask>): WorkloadTask => ({
  assignedTo: 1, status: "NOT_STARTED", dueDate: null, percentComplete: 0, ...o,
});

describe("summarizeTasks", () => {
  it("counts each bucket", () => {
    const w = summarizeTasks([
      t({ status: "IN_PROGRESS", percentComplete: 50 }),
      t({ status: "NOT_STARTED" }),
      t({ status: "ON_HOLD" }),
      t({ status: "PENDING_REVIEW", percentComplete: 90 }),
      t({ status: "COMPLETED", percentComplete: 100 }),
      t({ status: "CANCELLED" }),
    ], today);
    expect(w).toMatchObject({ total: 6, open: 4, inProgress: 1, pending: 3, completed: 1, cancelled: 1, overdue: 0 });
    // (50 + 0 + 0 + 90 + 100) / 5
    expect(w.progress).toBe(48);
  });

  it("computes overdue only for open tasks past due", () => {
    const w = summarizeTasks([
      t({ status: "IN_PROGRESS", dueDate: "2026-06-14" }),
      t({ status: "COMPLETED", dueDate: "2026-06-01" }),
      t({ status: "CANCELLED", dueDate: "2026-06-01" }),
      t({ status: "NOT_STARTED", dueDate: today }),
    ], today);
    expect(w.overdue).toBe(1);
  });

  it("handles empty list", () => {
    expect(summarizeTasks([], today).progress).toBe(0);
  });

  it("treats completed as 100 regardless of stored percent", () => {
    expect(summarizeTasks([t({ status: "COMPLETED", percentComplete: 20 })], today).progress).toBe(100);
  });
});

describe("aggregateWorkload", () => {
  it("groups by assignee, includes idle members, ignores unassigned/unknown", () => {
    const m = aggregateWorkload([1, 2, 3], [
      t({ assignedTo: 1, status: "IN_PROGRESS" }),
      t({ assignedTo: 1, status: "COMPLETED" }),
      t({ assignedTo: 2, status: "NOT_STARTED" }),
      t({ assignedTo: null }),
      t({ assignedTo: 99 }),
    ], today);
    expect(m.get(1)?.total).toBe(2);
    expect(m.get(2)?.pending).toBe(1);
    expect(m.get(3)?.total).toBe(0);
    expect(m.has(99)).toBe(false);
  });

  it("sums team totals with weighted progress", () => {
    const m = aggregateWorkload([1, 2], [
      t({ assignedTo: 1, status: "COMPLETED" }),
      t({ assignedTo: 2, status: "IN_PROGRESS", percentComplete: 0, dueDate: "2026-01-01" }),
    ], today);
    const s = sumWorkloads([...m.values()]);
    expect(s).toMatchObject({ total: 2, completed: 1, open: 1, overdue: 1, progress: 50 });
  });
});

describe("wouldRemoveLastAdmin", () => {
  const users = [
    { id: 1, role: "ADMIN" as const, active: true },
    { id: 2, role: "ADMIN" as const, active: false },
    { id: 3, role: "MEMBER" as const, active: true },
  ];
  it("blocks demoting or deactivating the only active admin", () => {
    expect(wouldRemoveLastAdmin(users, 1, { role: "MANAGER" })).toBe(true);
    expect(wouldRemoveLastAdmin(users, 1, { active: false })).toBe(true);
  });
  it("allows harmless changes and promoting others", () => {
    expect(wouldRemoveLastAdmin(users, 1, { role: "ADMIN", active: true })).toBe(false);
    expect(wouldRemoveLastAdmin(users, 3, { role: "VIEWER" })).toBe(false);
    expect(wouldRemoveLastAdmin(users.map((u) => (u.id === 2 ? { ...u, active: true } : u)), 1, { active: false })).toBe(false);
  });
});

describe("validation", () => {
  it("normalizes email and enforces password length", () => {
    const ok = createUserSchema.safeParse({ name: " Ann ", email: "ANN@Example.com", role: "MEMBER", password: "longenough" });
    expect(ok.success && ok.data.email).toBe("ann@example.com");
    expect(createUserSchema.safeParse({ name: "A", email: "a@b.co", role: "MEMBER", password: "short" }).success).toBe(false);
    expect(createUserSchema.safeParse({ name: "A", email: "a@b.co", role: "BOSS", password: "longenough" }).success).toBe(false);
  });
  it("requires at least one task for bulk assign", () => {
    expect(bulkAssignSchema.safeParse({ assigneeId: 1, taskIds: [] }).success).toBe(false);
    expect(bulkAssignSchema.safeParse({ assigneeId: 1, taskIds: [1, 2] }).success).toBe(true);
  });
});
