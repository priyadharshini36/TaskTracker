import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/domain";
import { activeFilterCount, parseTaskQuery, type RawParams } from "@/lib/tracking/query";
import { listPeople, searchTasks } from "@/lib/tracking/search";
import { TaskFormButton } from "@/components/task-form";
import { PageHeader } from "@/components/ui";
import { FilterBar } from "@/components/tracking/filter-bar";
import { TaskList, TaskTable } from "@/components/tracking/task-table";
import { ViewSwitcher } from "@/components/tracking/view-switcher";

export const metadata = { title: "Tasks" };

export default async function TasksPage({ searchParams }: { searchParams: Promise<RawParams> }) {
  const user = await requirePermission("tasks:view");
  const sp = await searchParams;
  const query = parseTaskQuery(sp);
  const asList = sp.view === "list";
  const [result, people] = await Promise.all([searchTasks(query, user), listPeople()]);
  const canCreate = can(user.role, "task:create");
  const base = { path: "/tasks", extra: asList ? { view: "list" } : undefined };
  const props = {
    rows: result.rows, total: result.total, page: result.page, pageCount: result.pageCount,
    query, role: user.role, base, filtered: activeFilterCount(query) > 0,
  };

  return (
    <>
      <PageHeader title="Tasks" description={`${result.total} ${result.total === 1 ? "task" : "tasks"}`}
        actions={
          <>
            <ViewSwitcher active={asList ? "list" : "table"} query={query} />
            {canCreate ? <TaskFormButton assignees={people} canAssign={can(user.role, "task:assign")} selfId={user.id} /> : null}
          </>
        } />
      <FilterBar query={query} people={people} />
      {asList ? <TaskList {...props} /> : <TaskTable {...props} />}
    </>
  );
}
