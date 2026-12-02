import { AlertTriangle, CalendarClock, CheckCircle2, Clock, ListChecks, Loader, UserCheck } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { todayISO } from "@/lib/domain";
import { getCompletionTrends, getDashboardCounts, getMemberPerformance, getStatusDistribution } from "@/lib/analytics";
import { PageHeader } from "@/components/ui";
import { StatLink } from "@/components/dashboard/stat-link";
import { MemberChart, StatusChart, TrendChart } from "@/components/dashboard/charts";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const user = await requireUser();
  const { denied } = await searchParams;
  const today = todayISO();
  const [c, statuses, trends, members] = await Promise.all([
    getDashboardCounts(user.id, today), getStatusDistribution(), getCompletionTrends(today), getMemberPerformance(today),
  ]);

  return (
    <>
      <PageHeader title={`Welcome back, ${user.name.split(" ")[0]}`} description="Here is where your team's work stands today." />
      {denied ? <p role="alert" className="mb-4 rounded-lg border border-danger/30 bg-danger/10 px-4 py-2 text-sm text-danger">You do not have access to that page.</p> : null}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatLink href="/tasks" label="Total tasks" value={c.total} icon={ListChecks} />
        <StatLink href="/tasks?status=NOT_STARTED" label="Pending" value={c.pending} icon={Clock} hint="Not started" />
        <StatLink href="/tasks?status=IN_PROGRESS" label="In progress" value={c.inProgress} icon={Loader} tone="info" />
        <StatLink href="/tasks?status=COMPLETED" label="Completed" value={c.completed} icon={CheckCircle2} tone="success" />
        <StatLink href="/tasks?overdue=1" label="Overdue" value={c.overdue} icon={AlertTriangle} tone={c.overdue ? "danger" : "neutral"} />
        <StatLink href="/tasks?today=1" label="Due today" value={c.dueToday} icon={CalendarClock} tone="warning" />
        <StatLink href="/tasks?mine=1" label="Assigned to me" value={c.assignedToMe} icon={UserCheck} tone="accent" hint="All statuses" />
      </div>
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <StatusChart data={statuses} />
        <TrendChart week={trends.week} month={trends.month} />
      </div>
      <div className="mt-4"><MemberChart data={members} /></div>
    </>
  );
}
