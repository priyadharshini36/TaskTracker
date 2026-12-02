import Link from "next/link";
import { CalendarDays, KanbanSquare, List, Table2, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { filtersOnlyQueryString, type TaskQuery } from "@/lib/tracking/query";

export type TrackingView = "table" | "list" | "board" | "calendar";

const VIEWS: { id: TrackingView; label: string; icon: LucideIcon; path: string }[] = [
  { id: "table", label: "Table", icon: Table2, path: "/tasks" },
  { id: "list", label: "List", icon: List, path: "/tasks?view=list" },
  { id: "board", label: "Board", icon: KanbanSquare, path: "/board" },
  { id: "calendar", label: "Calendar", icon: CalendarDays, path: "/calendar" },
];

/** Switches between the four views, carrying the active filters along. */
export function ViewSwitcher({ active, query }: { active: TrackingView; query: TaskQuery }) {
  const filters = filtersOnlyQueryString(query);
  return (
    <nav aria-label="Task views" className="inline-flex rounded-lg border border-border bg-surface p-0.5">
      {VIEWS.map(({ id, label, icon: Icon, path }) => {
        const params = new URLSearchParams(filters);
        const [base, extra] = path.split("?");
        if (extra) for (const [k, v] of new URLSearchParams(extra)) params.set(k, v);
        const qs = params.toString();
        return (
          <Link key={id} href={qs ? `${base}?${qs}` : base} aria-current={active === id ? "page" : undefined}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-sm font-medium transition",
              active === id ? "bg-accent text-accent-fg" : "text-muted hover:bg-surface-2 hover:text-text",
            )}>
            <Icon className="size-4" /> <span className="hidden sm:inline">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
