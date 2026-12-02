import Link from "next/link";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ListChecks } from "lucide-react";
import { format } from "date-fns";
import { QuickStatus } from "@/components/activity/quick-status";
import { buttonClass, Card, EmptyState, OverdueBadge, PriorityBadge, ProgressBar, StatusBadge } from "@/components/ui";
import { cn } from "@/lib/cn";
import { isOverdue, type Role } from "@/lib/domain";
import { toQueryString, type SortKey, type TaskQuery } from "@/lib/tracking/query";
import type { TrackedTask } from "@/lib/tracking/search";

export type TrackingBase = { path: string; extra?: Record<string, string> };

export function hrefFor(base: TrackingBase, q: TaskQuery, patch: Partial<TaskQuery>): string {
  const p = new URLSearchParams(toQueryString({ ...q, ...patch }));
  for (const [k, v] of Object.entries(base.extra ?? {})) p.set(k, v);
  const qs = p.toString();
  return qs ? `${base.path}?${qs}` : base.path;
}

const dateText = (d: string | null) => (d ? format(new Date(`${d}T00:00:00`), "d MMM yyyy") : "-");

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: "taskNo", label: "Task ID" },
  { key: "title", label: "Name" },
  { key: "assignedBy", label: "Assigned by" },
  { key: "assignedTo", label: "Assigned to" },
  { key: "start", label: "Start" },
  { key: "due", label: "Due" },
  { key: "priority", label: "Priority" },
  { key: "status", label: "Status" },
  { key: "percent", label: "% complete" },
  { key: "updated", label: "Last updated" },
];

export function Pagination({
  base, query, page, pageCount, total,
}: { base: TrackingBase; query: TaskQuery; page: number; pageCount: number; total: number }) {
  const from = total === 0 ? 0 : (page - 1) * query.pageSize + 1;
  const to = Math.min(total, page * query.pageSize);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-sm text-muted">
      <span>{from}-{to} of {total}</span>
      <div className="flex items-center gap-2">
        <Link aria-label="Previous page" aria-disabled={page <= 1} tabIndex={page <= 1 ? -1 : undefined}
          className={cn(buttonClass("secondary", "sm"), page <= 1 && "pointer-events-none opacity-50")}
          href={hrefFor(base, query, { page: page - 1 })}><ChevronLeft className="size-4" /></Link>
        <span className="tabular-nums">Page {page} / {pageCount}</span>
        <Link aria-label="Next page" aria-disabled={page >= pageCount} tabIndex={page >= pageCount ? -1 : undefined}
          className={cn(buttonClass("secondary", "sm"), page >= pageCount && "pointer-events-none opacity-50")}
          href={hrefFor(base, query, { page: page + 1 })}><ChevronRight className="size-4" /></Link>
      </div>
    </div>
  );
}

interface Props {
  rows: TrackedTask[]; total: number; page: number; pageCount: number;
  query: TaskQuery; role: Role; base: TrackingBase; filtered: boolean;
}

const emptyState = (filtered: boolean) => (
  <EmptyState icon={ListChecks} title={filtered ? "No tasks match these filters" : "No tasks yet"}
    description={filtered ? "Try removing a filter or widening the date range." : "Tasks you create or are assigned will appear here."} />
);

/** Server-sorted, server-paginated table. Sort headers and pager are plain links (URL state). */
export function TaskTable({ rows, total, page, pageCount, query, role, base, filtered }: Props) {
  if (rows.length === 0) return <Card>{emptyState(filtered)}</Card>;
  return (
    <Card>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-border text-xs uppercase tracking-wide text-muted">
              {COLUMNS.map((c) => {
                const active = query.sort === c.key;
                const dir = active && query.dir === "asc" ? "desc" : "asc";
                return (
                  <th key={c.key} scope="col" className="whitespace-nowrap px-4 py-3 font-medium"
                    aria-sort={active ? (query.dir === "asc" ? "ascending" : "descending") : undefined}>
                    <Link href={hrefFor(base, query, { sort: c.key, dir, page: 1 })} className="inline-flex items-center gap-1 hover:text-text">
                      {c.label}
                      {active ? (query.dir === "asc" ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />) : null}
                    </Link>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-border last:border-0 hover:bg-surface-2">
                <td className="px-4 py-3 font-mono text-xs text-muted">{r.taskNo}</td>
                <td className="max-w-72 px-4 py-3"><Link href={`/tasks/${r.id}`} className="font-medium hover:text-accent hover:underline">{r.title}</Link></td>
                <td className="whitespace-nowrap px-4 py-3">{r.assignedByName ?? <span className="text-muted">-</span>}</td>
                <td className="whitespace-nowrap px-4 py-3">{r.assignedToName ?? <span className="text-muted">Unassigned</span>}</td>
                <td className="whitespace-nowrap px-4 py-3">{dateText(r.startDate)}</td>
                <td className="whitespace-nowrap px-4 py-3">
                  <span className="flex items-center gap-2">{dateText(r.dueDate)}{isOverdue(r) ? <OverdueBadge /> : null}</span>
                </td>
                <td className="px-4 py-3"><PriorityBadge priority={r.priority} /></td>
                <td className="px-4 py-3"><QuickStatus taskId={r.id} status={r.status} role={role} editable={r.canEdit} /></td>
                <td className="w-36 px-4 py-3"><ProgressBar value={r.percentComplete} /></td>
                <td className="whitespace-nowrap px-4 py-3 text-muted">{format(r.updatedAt, "d MMM yyyy, HH:mm")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination base={base} query={query} page={page} pageCount={pageCount} total={total} />
    </Card>
  );
}

/** Compact card-style list; same data, server paging, sorted by the active sort. */
export function TaskList({ rows, total, page, pageCount, query, role, base, filtered }: Props) {
  if (rows.length === 0) return <Card>{emptyState(filtered)}</Card>;
  return (
    <Card>
      <ul className="divide-y divide-border">
        {rows.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 hover:bg-surface-2">
            <div className="min-w-0 flex-1 basis-64">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-muted">{r.taskNo}</span>
                <PriorityBadge priority={r.priority} />
                {isOverdue(r) ? <OverdueBadge /> : null}
              </div>
              <Link href={`/tasks/${r.id}`} className="mt-0.5 block truncate font-medium hover:text-accent hover:underline">{r.title}</Link>
              <p className="mt-0.5 text-xs text-muted">
                {r.assignedToName ?? "Unassigned"} · due {dateText(r.dueDate)} · updated {format(r.updatedAt, "d MMM")}
              </p>
            </div>
            <div className="w-28"><ProgressBar value={r.percentComplete} /></div>
            <div className="w-40 text-right">
              {r.canEdit
                ? <QuickStatus taskId={r.id} status={r.status} role={role} editable />
                : <StatusBadge status={r.status} />}
            </div>
          </li>
        ))}
      </ul>
      <Pagination base={base} query={query} page={page} pageCount={pageCount} total={total} />
    </Card>
  );
}
