import { describe, expect, it } from "vitest";
import {
  DEFAULT_QUERY, escapeLike, filtersOnlyQueryString, groupByDate, monthGrid, parseTaskQuery, shiftMonth, toQueryString,
} from "@/lib/tracking/query";
import { canDrop } from "@/lib/tracking/drop";

describe("tracking query", () => {
  it("falls back to defaults on garbage", () => {
    const q = parseTaskQuery({ status: "NOPE,IN_PROGRESS", sort: "drop table", page: "-3", size: "7", from: "2026-13-45", assignee: "abc" });
    expect(q.status).toEqual(["IN_PROGRESS"]);
    expect(q.sort).toBe(DEFAULT_QUERY.sort);
    expect(q.page).toBe(1);
    expect(q.pageSize).toBe(10);
    expect(q.from).toBeNull();
    expect(q.assignee).toBeNull();
  });

  it("round-trips through the query string", () => {
    const q = parseTaskQuery({ q: "bug", status: "ON_HOLD,COMPLETED", priority: "HIGH", mine: "1", overdue: "1", from: "2026-01-01", to: "2026-02-01", sort: "due", dir: "asc", page: "3", size: "25" });
    expect(parseTaskQuery(Object.fromEntries(new URLSearchParams(toQueryString(q))))).toEqual(q);
    expect(toQueryString(DEFAULT_QUERY)).toBe("");
    expect(filtersOnlyQueryString({ ...q, page: 3 })).not.toContain("page");
  });

  it("builds a Monday-first month grid", () => {
    const g = monthGrid("2026-02"); // Feb 1 2026 is a Sunday
    expect(g.weeks[0][0]).toBe("2026-01-26");
    expect(g.weeks[0][6]).toBe("2026-02-01");
    expect(g.weeks.every((w) => w.length === 7)).toBe(true);
    expect(g.end).toBe("2026-03-01");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
  });

  it("groups by due date and escapes LIKE input", () => {
    const m = groupByDate([{ dueDate: "2026-01-01" }, { dueDate: null }, { dueDate: "2026-01-01" }]);
    expect(m.get("2026-01-01")).toHaveLength(2);
    expect(escapeLike("50%_x\\")).toBe("50\\%\\_x\\\\");
  });
});

describe("kanban drop rules", () => {
  it("honours ownership and shared transitions", () => {
    expect(canDrop("MEMBER", { status: "NOT_STARTED", canEdit: true }, "IN_PROGRESS")).toBe(true);
    expect(canDrop("MEMBER", { status: "NOT_STARTED", canEdit: false }, "IN_PROGRESS")).toBe(false);
    expect(canDrop("VIEWER", { status: "NOT_STARTED", canEdit: false }, "IN_PROGRESS")).toBe(false);
    expect(canDrop("MEMBER", { status: "NOT_STARTED", canEdit: true }, "COMPLETED")).toBe(false); // not an allowed edge
    expect(canDrop("MEMBER", { status: "COMPLETED", canEdit: true }, "IN_PROGRESS")).toBe(false); // reopen is manager-only
    expect(canDrop("MANAGER", { status: "COMPLETED", canEdit: true }, "IN_PROGRESS")).toBe(true);
  });
});
