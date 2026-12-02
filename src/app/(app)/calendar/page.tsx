import { requirePermission } from "@/lib/auth";
import { todayISO } from "@/lib/domain";
import { currentMonth, monthGrid, parseTaskQuery, type RawParams } from "@/lib/tracking/query";
import { listPeople, searchCalendarTasks } from "@/lib/tracking/search";
import { PageHeader } from "@/components/ui";
import { CalendarView } from "@/components/tracking/calendar-view";
import { FilterBar } from "@/components/tracking/filter-bar";
import { ViewSwitcher } from "@/components/tracking/view-switcher";

export const metadata = { title: "Calendar" };

export default async function CalendarPage({ searchParams }: { searchParams: Promise<RawParams> }) {
  const user = await requirePermission("tasks:view");
  const query = parseTaskQuery(await searchParams);
  const today = todayISO();
  const month = query.month ?? currentMonth(today);
  const { start, end } = monthGrid(month);
  const [tasks, people] = await Promise.all([searchCalendarTasks(query, user, start, end, today), listPeople()]);

  return (
    <>
      <PageHeader title="Calendar" description="Tasks by due date" actions={<ViewSwitcher active="calendar" query={query} />} />
      <FilterBar query={query} people={people} showDates={false} />
      <CalendarView tasks={tasks} month={month} today={today} query={{ ...query, month }} />
    </>
  );
}
