"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { Input, Select } from "@/components/form";
import { Button, Card } from "@/components/ui";
import { cn } from "@/lib/cn";
import {
  PRIORITIES, PRIORITY_LABEL, STATUSES, STATUS_LABEL, type TaskPriority, type TaskStatus,
} from "@/lib/domain";
import { activeFilterCount, parseTaskQuery, toQueryString, type TaskQuery } from "@/lib/tracking/query";

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick}
      className={cn(
        "h-8 rounded-full border px-3 text-xs font-medium transition",
        active ? "border-accent bg-accent text-accent-fg" : "border-border bg-surface text-muted hover:bg-surface-2 hover:text-text",
      )}>
      {children}
    </button>
  );
}

/** URL-synced filter controls. Every change rewrites the query string and resets paging. */
export function FilterBar({
  query, people, showDates = true,
}: { query: TaskQuery; people: { id: number; name: string }[]; showDates?: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [, start] = useTransition();
  const [text, setText] = useState(query.q);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Keep the box in sync when the URL changes elsewhere (clear, back button).
  useEffect(() => setText(query.q), [query.q]);
  useEffect(() => () => clearTimeout(timer.current), []);

  function apply(patch: Partial<TaskQuery>) {
    // Re-parse the live URL so non-filter params (view, month, sort) survive.
    const live = parseTaskQuery(Object.fromEntries(sp.entries()));
    const next = toQueryString({ ...live, ...patch, page: 1 });
    const keep = new URLSearchParams(next);
    const view = sp.get("view");
    if (view) keep.set("view", view);
    const qs = keep.toString();
    start(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  }

  const toggle = <T extends string>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const count = activeFilterCount(query);

  return (
    <Card className="mb-4 space-y-3 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input aria-label="Search tasks" placeholder="Search ID, title or description" className="pl-9" value={text}
            onChange={(e) => {
              setText(e.target.value);
              clearTimeout(timer.current);
              timer.current = setTimeout(() => apply({ q: e.target.value.trim() }), 350);
            }} />
        </div>
        <Select aria-label="Assignee" className="w-44" value={query.assignee ?? ""}
          onChange={(e) => apply({ assignee: e.target.value ? Number(e.target.value) : null })}>
          <option value="">All assignees</option>
          {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
        <Select aria-label="Assigned by" className="w-44" value={query.by ?? ""}
          onChange={(e) => apply({ by: e.target.value ? Number(e.target.value) : null })}>
          <option value="">Any assigner</option>
          {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
        {showDates ? (
          <div className="flex items-center gap-1.5 text-xs text-muted">
            Due
            <Input type="date" aria-label="Due from" className="w-36" value={query.from ?? ""}
              max={query.to ?? undefined} onChange={(e) => apply({ from: e.target.value || null })} />
            to
            <Input type="date" aria-label="Due to" className="w-36" value={query.to ?? ""}
              min={query.from ?? undefined} onChange={(e) => apply({ to: e.target.value || null })} />
          </div>
        ) : null}
        {count > 0 ? (
          <Button variant="ghost" size="sm" icon={X} onClick={() => { setText(""); apply({ ...parseTaskQuery({}), sort: query.sort, dir: query.dir, pageSize: query.pageSize, month: query.month }); }}>
            Clear ({count})
          </Button>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <Chip active={query.mine} onClick={() => apply({ mine: !query.mine })}>Mine</Chip>
        <Chip active={query.overdue} onClick={() => apply({ overdue: !query.overdue })}>Overdue</Chip>
        <Chip active={query.dueToday} onClick={() => apply({ dueToday: !query.dueToday })}>Due today</Chip>
        <span className="mx-1 h-5 w-px bg-border" aria-hidden />
        {STATUSES.map((s: TaskStatus) => (
          <Chip key={s} active={query.status.includes(s)} onClick={() => apply({ status: toggle(query.status, s) })}>{STATUS_LABEL[s]}</Chip>
        ))}
        <span className="mx-1 h-5 w-px bg-border" aria-hidden />
        {PRIORITIES.map((p: TaskPriority) => (
          <Chip key={p} active={query.priority.includes(p)} onClick={() => apply({ priority: toggle(query.priority, p) })}>{PRIORITY_LABEL[p]}</Chip>
        ))}
      </div>
    </Card>
  );
}
