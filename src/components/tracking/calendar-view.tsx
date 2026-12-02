import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { format } from "date-fns";
import { buttonClass, Card } from "@/components/ui";
import { cn } from "@/lib/cn";
import { isClosed, isOverdue } from "@/lib/domain";
import { currentMonth, groupByDate, monthGrid, shiftMonth, type TaskQuery } from "@/lib/tracking/query";
import type { TrackedTask } from "@/lib/tracking/search";
import { hrefFor } from "./task-table";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MAX_PER_DAY = 3;
const base = { path: "/calendar" };

function chipClass(t: TrackedTask) {
  if (isClosed(t.status)) return "bg-success/10 text-success line-through decoration-1";
  if (isOverdue(t)) return "bg-danger/10 text-danger";
  if (t.priority === "CRITICAL" || t.priority === "HIGH") return "bg-warning/10 text-warning";
  return "bg-accent/10 text-accent";
}

/** Month grid (Monday first) placing each task on its due date. Tasks link to the detail page. */
export function CalendarView({ tasks, month, today, query }: { tasks: TrackedTask[]; month: string; today: string; query: TaskQuery }) {
  const { weeks } = monthGrid(month);
  const byDate = groupByDate(tasks);
  const label = format(new Date(`${month}-01T00:00:00`), "MMMM yyyy");
  const go = (m: string) => hrefFor(base, query, { month: m });
  return (
    <Card>
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <h2 className="text-lg font-semibold">{label}</h2>
        <div className="flex items-center gap-2">
          <Link href={go(shiftMonth(month, -1))} aria-label="Previous month" className={buttonClass("secondary", "sm")}><ChevronLeft className="size-4" /></Link>
          <Link href={go(currentMonth(today))} className={buttonClass("secondary", "sm")}>Today</Link>
          <Link href={go(shiftMonth(month, 1))} aria-label="Next month" className={buttonClass("secondary", "sm")}><ChevronRight className="size-4" /></Link>
        </div>
      </div>
      <div className="overflow-x-auto">
        <div className="min-w-[44rem]">
          <div className="grid grid-cols-7 border-b border-border text-xs uppercase tracking-wide text-muted">
            {WEEKDAYS.map((d) => <div key={d} className="px-2 py-2">{d}</div>)}
          </div>
          {weeks.map((week, wi) => (
            <div key={wi} className="grid grid-cols-7 border-b border-border last:border-0">
              {week.map((date) => {
                const inMonth = date.startsWith(month);
                const list = byDate.get(date) ?? [];
                return (
                  <div key={date} className={cn("min-h-28 border-r border-border p-1.5 last:border-r-0", !inMonth && "bg-surface-2/50")}>
                    <span className={cn(
                      "mb-1 inline-flex size-6 items-center justify-center rounded-full text-xs tabular-nums",
                      date === today ? "bg-accent font-semibold text-accent-fg" : inMonth ? "text-text" : "text-muted",
                    )}>{Number(date.slice(8))}</span>
                    <ul className="space-y-1">
                      {list.slice(0, MAX_PER_DAY).map((t) => (
                        <li key={t.id}>
                          <Link href={`/tasks/${t.id}`} title={`${t.taskNo} ${t.title}`}
                            className={cn("block truncate rounded px-1.5 py-0.5 text-xs font-medium hover:opacity-80", chipClass(t))}>
                            {t.title}
                          </Link>
                        </li>
                      ))}
                      {list.length > MAX_PER_DAY ? (
                        <li>
                          <Link href={hrefFor({ path: "/tasks" }, query, { from: date, to: date })}
                            className="px-1.5 text-xs text-muted hover:text-text hover:underline">
                            +{list.length - MAX_PER_DAY} more
                          </Link>
                        </li>
                      ) : null}
                    </ul>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}
