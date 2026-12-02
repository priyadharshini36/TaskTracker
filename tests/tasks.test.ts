import { describe, expect, it } from "vitest";
import { daysUntilDue, isDueToday, isOverdue, taskInputSchema } from "@/lib/tasks";

const base = { title: "Fix", priority: "HIGH" };

describe("task helpers", () => {
  it("overdue / due today", () => {
    expect(isOverdue({ dueDate: "2026-01-01", status: "ON_HOLD" }, "2026-01-02")).toBe(true);
    expect(isOverdue({ dueDate: "2026-01-01", status: "CANCELLED" }, "2026-01-02")).toBe(false);
    expect(isDueToday({ dueDate: "2026-01-02", status: "COMPLETED" }, "2026-01-02")).toBe(false);
    expect(daysUntilDue("2026-01-05", "2026-01-02")).toBe(3);
    expect(daysUntilDue("2026-01-01", "2026-01-02")).toBe(-1);
    expect(daysUntilDue(null, "2026-01-02")).toBeNull();
  });
});

describe("taskInputSchema", () => {
  it("accepts minimal input with defaults", () => {
    const r = taskInputSchema.parse(base);
    expect(r).toMatchObject({ description: "", percentComplete: 0, startDate: null, dueDate: null, assignedTo: null });
  });
  it("coerces form strings", () => {
    const r = taskInputSchema.parse({ ...base, assignedTo: "4", percentComplete: "40", startDate: "", dueDate: "2026-03-01" });
    expect(r.assignedTo).toBe(4);
    expect(r.percentComplete).toBe(40);
    expect(r.dueDate).toBe("2026-03-01");
  });
  it("rejects empty title and bad percent", () => {
    expect(taskInputSchema.safeParse({ ...base, title: "  " }).success).toBe(false);
    expect(taskInputSchema.safeParse({ ...base, percentComplete: 101 }).success).toBe(false);
    expect(taskInputSchema.safeParse({ ...base, percentComplete: -1 }).success).toBe(false);
    expect(taskInputSchema.safeParse({ ...base, priority: "URGENT" }).success).toBe(false);
  });
  it("requires due >= start and valid dates", () => {
    expect(taskInputSchema.safeParse({ ...base, startDate: "2026-03-02", dueDate: "2026-03-01" }).success).toBe(false);
    expect(taskInputSchema.safeParse({ ...base, startDate: "2026-03-01", dueDate: "2026-03-01" }).success).toBe(true);
    expect(taskInputSchema.safeParse({ ...base, dueDate: "2026-02-31" }).success).toBe(false);
  });
});
