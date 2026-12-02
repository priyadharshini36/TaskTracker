import { describe, expect, it } from "vitest";
import { buildReport, selectTasks, type TaskRecord } from "@/lib/reports/build";
import { monthRange, parseReportParams, reportFileName, resolveRange, weekRange } from "@/lib/reports/range";

const TODAY = "2026-12-02"; // Wednesday

function task(p: Partial<TaskRecord>): TaskRecord {
  return {
    taskNo: "TSK-0001", title: "T", priority: "MEDIUM", status: "IN_PROGRESS", percentComplete: 0,
    startDate: null, dueDate: null, createdDate: "2026-11-01", completedDate: null,
    assigneeId: 1, assigneeName: "Ann", ...p,
  };
}

describe("date ranges", () => {
  it("daily is a single day, defaulting to today", () => {
    expect(resolveRange("daily", TODAY)).toMatchObject({ from: TODAY, to: TODAY });
    expect(resolveRange("daily", TODAY, { anchor: "2026-01-05" })).toMatchObject({ from: "2026-01-05", to: "2026-01-05" });
  });
  it("weeks run Monday to Sunday, including across year ends", () => {
    expect(weekRange("2026-12-02")).toEqual({ from: "2026-11-30", to: "2026-12-06" });
    expect(weekRange("2026-12-06")).toEqual({ from: "2026-11-30", to: "2026-12-06" });
    expect(weekRange("2027-01-01")).toEqual({ from: "2026-12-28", to: "2027-01-03" });
  });
  it("months handle length and leap years", () => {
    expect(monthRange("2026-12-15")).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(monthRange("2028-02-10")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    expect(monthRange("2026-02-10").to).toBe("2026-02-28");
  });
  it("falls back to today for invalid anchors and swaps reversed custom bounds", () => {
    expect(resolveRange("weekly", TODAY, { anchor: "2026-02-31" }).from).toBe("2026-11-30");
    expect(resolveRange("completed", TODAY, { from: "2026-12-10", to: "2026-12-01" })).toMatchObject({ from: "2026-12-01", to: "2026-12-10" });
    expect(resolveRange("pending", TODAY)).toMatchObject({ from: null, to: null, label: "All dates" });
  });
  it("parses URL params leniently", () => {
    expect(parseReportParams({ type: "bogus", date: "nope", employee: "7" })).toMatchObject({ type: "weekly", employee: 7 });
    expect(parseReportParams({ type: "overdue", from: "2026-01-01" })).toMatchObject({ type: "overdue", from: "2026-01-01" });
  });
  it("builds safe file names", () => {
    expect(reportFileName("weekly", resolveRange("weekly", TODAY), "xlsx")).toBe("task-report-weekly-2026-11-30_to_2026-12-06.xlsx");
    expect(reportFileName("daily", resolveRange("daily", TODAY), "pdf")).toBe("task-report-daily-2026-12-02.pdf");
  });
});

describe("report building", () => {
  const range = resolveRange("weekly", TODAY);
  const tasks = [
    task({ taskNo: "TSK-0001", dueDate: "2026-12-03" }),
    task({ taskNo: "TSK-0002", createdDate: "2026-10-01", dueDate: "2026-10-05" }), // outside, overdue
    task({ taskNo: "TSK-0003", status: "COMPLETED", completedDate: "2026-12-01", createdDate: "2026-11-01" }),
    task({ taskNo: "TSK-0004", status: "CANCELLED", dueDate: "2026-10-05" }),
  ];
  it("selects period tasks by created/due/completed date", () => {
    expect(selectTasks("weekly", tasks, range, TODAY).map((t) => t.taskNo)).toEqual(["TSK-0001", "TSK-0003"]);
  });
  it("overdue excludes closed tasks and is computed", () => {
    expect(selectTasks("overdue", tasks, { from: null, to: null }, TODAY).map((t) => t.taskNo)).toEqual(["TSK-0002"]);
  });
  it("pending is open tasks, optionally limited by due date", () => {
    expect(selectTasks("pending", tasks, { from: null, to: null }, TODAY).length).toBe(2);
    expect(selectTasks("pending", tasks, { from: "2026-12-01", to: "2026-12-31" }, TODAY).map((t) => t.taskNo)).toEqual(["TSK-0001"]);
  });
  it("completed filters on completion date", () => {
    expect(selectTasks("completed", tasks, range, TODAY).map((t) => t.taskNo)).toEqual(["TSK-0003"]);
    expect(selectTasks("completed", tasks, { from: "2026-12-02", to: null }, TODAY)).toEqual([]);
  });
  it("employee report aggregates per person and matches the summary", () => {
    const r = buildReport({
      type: "employee", range: resolveRange("employee", TODAY), today: TODAY, scopeLabel: "All",
      tasks: [...tasks, task({ taskNo: "TSK-0005", assigneeId: 2, assigneeName: "Bob", status: "COMPLETED", percentComplete: 100, completedDate: "2026-12-01" })],
    });
    expect(r.rows[0]).toEqual(["Ann", 4, 1, 2, 1, "25%", "0%"]);
    expect(r.rows[1]).toEqual(["Bob", 1, 1, 0, 0, "100%", "100%"]);
    expect(r.summary.find((s) => s.label === "Tasks")?.value).toBe(5);
  });
  it("rows always match column count", () => {
    const r = buildReport({ type: "weekly", range, today: TODAY, scopeLabel: "All", tasks });
    for (const row of r.rows) expect(row).toHaveLength(r.columns.length);
  });
});
