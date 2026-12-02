import { describe, expect, it } from "vitest";
import { can, canModifyTask, formatTaskNo, isDueToday, isOverdue } from "@/lib/domain";

describe("overdue", () => {
  it("is computed from due date and open status", () => {
    expect(isOverdue({ dueDate: "2026-01-01", status: "IN_PROGRESS" }, "2026-01-02")).toBe(true);
    expect(isOverdue({ dueDate: "2026-01-01", status: "COMPLETED" }, "2026-01-02")).toBe(false);
    expect(isOverdue({ dueDate: "2026-01-02", status: "NOT_STARTED" }, "2026-01-02")).toBe(false);
    expect(isOverdue({ dueDate: null, status: "NOT_STARTED" }, "2026-01-02")).toBe(false);
    expect(isDueToday({ dueDate: "2026-01-02", status: "ON_HOLD" }, "2026-01-02")).toBe(true);
  });
});

describe("permissions", () => {
  it("enforces the role matrix", () => {
    expect(can("ADMIN", "users:manage")).toBe(true);
    expect(can("MANAGER", "users:manage")).toBe(false);
    expect(can("MANAGER", "task:assign")).toBe(true);
    expect(can("MEMBER", "task:assign")).toBe(false);
    expect(can("MEMBER", "task:create")).toBe(true);
    expect(can("VIEWER", "task:create")).toBe(false);
    expect(can(undefined, "tasks:view")).toBe(false);
  });
  it("limits members to their own tasks", () => {
    const task = { assignedTo: 2, assignedBy: 1 };
    expect(canModifyTask({ id: 2, role: "MEMBER" }, task)).toBe(true);
    expect(canModifyTask({ id: 3, role: "MEMBER" }, task)).toBe(false);
    expect(canModifyTask({ id: 3, role: "MANAGER" }, task)).toBe(true);
    expect(canModifyTask({ id: 2, role: "VIEWER" }, task)).toBe(false);
  });
});

describe("task numbers", () => {
  it("pads to four digits", () => expect(formatTaskNo(7)).toBe("TSK-0007"));
});
