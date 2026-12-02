import { requirePermission } from "@/lib/auth";
import { parseTaskQuery, type RawParams } from "@/lib/tracking/query";
import { BOARD_LIMIT, listPeople, searchBoardTasks } from "@/lib/tracking/search";
import { PageHeader } from "@/components/ui";
import { FilterBar } from "@/components/tracking/filter-bar";
import { KanbanBoard } from "@/components/tracking/kanban-board";
import { ViewSwitcher } from "@/components/tracking/view-switcher";

export const metadata = { title: "Board" };

export default async function BoardPage({ searchParams }: { searchParams: Promise<RawParams> }) {
  const user = await requirePermission("tasks:view");
  const query = parseTaskQuery(await searchParams);
  const [{ rows, truncated }, people] = await Promise.all([searchBoardTasks(query, user), listPeople()]);
  const readOnly = !rows.some((r) => r.canEdit);

  return (
    <>
      <PageHeader title="Board"
        description={readOnly ? "Read-only: you cannot move these tasks." : "Drag a card to another column to change its status."}
        actions={<ViewSwitcher active="board" query={query} />} />
      <FilterBar query={query} people={people} showDates={false} />
      {truncated ? <p className="mb-3 text-sm text-warning">Showing the first {BOARD_LIMIT} tasks. Narrow the filters to see the rest.</p> : null}
      <KanbanBoard tasks={rows} role={user.role} />
    </>
  );
}
