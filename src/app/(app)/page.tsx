import { AlertTriangle, CalendarClock, CheckCircle2, ListChecks, Loader } from "lucide-react";
import { and, eq, notInArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { tasks } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { CLOSED_STATUSES, todayISO } from "@/lib/domain";
import { PageHeader, StatCard } from "@/components/ui";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const user = await requireUser();
  const { denied } = await searchParams;
  const today = todayISO();
  const open = notInArray(tasks.status, [...CLOSED_STATUSES]);

  const [row] = await db
    .select({
      total: sql<number>`count(*)::int`,
      inProgress: sql<number>`count(*) filter (where ${tasks.status} = 'IN_PROGRESS')::int`,
      completed: sql<number>`count(*) filter (where ${tasks.status} = 'COMPLETED')::int`,
      overdue: sql<number>`count(*) filter (where ${tasks.dueDate} < ${today} and ${open})::int`,
      dueToday: sql<number>`count(*) filter (where ${tasks.dueDate} = ${today} and ${open})::int`,
    })
    .from(tasks);

  const [mine] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(tasks)
    .where(and(eq(tasks.assignedTo, user.id), open));

  return (
    <>
      <PageHeader title={`Welcome back, ${user.name.split(" ")[0]}`} description="Here is where your team's work stands today." />
      {denied ? <p role="alert" className="mb-4 rounded-lg border border-danger/30 bg-danger/10 px-4 py-2 text-sm text-danger">You do not have access to that page.</p> : null}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total tasks" value={row?.total ?? 0} icon={ListChecks} hint={`${mine?.n ?? 0} open and assigned to you`} />
        <StatCard label="In progress" value={row?.inProgress ?? 0} icon={Loader} tone="info" />
        <StatCard label="Completed" value={row?.completed ?? 0} icon={CheckCircle2} tone="success" />
        <StatCard label="Overdue" value={row?.overdue ?? 0} icon={AlertTriangle} tone="danger" hint={`${row?.dueToday ?? 0} due today`} />
      </div>
      <p className="mt-6 flex items-center gap-2 text-sm text-muted"><CalendarClock className="size-4" /> {today}</p>
    </>
  );
}
