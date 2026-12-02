import { asc, eq } from "drizzle-orm";
import { BarChart3, CheckCircle2, ListChecks, AlertTriangle } from "lucide-react";
import { db } from "@/db";
import { users } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { can, todayISO } from "@/lib/domain";
import { getReport } from "@/lib/reports/data";
import { parseReportParams } from "@/lib/reports/range";
import { PageHeader, StatCard } from "@/components/ui";
import { ReportFilters } from "@/components/reports/report-filters";
import { ReportTable } from "@/components/reports/report-table";

export const metadata = { title: "Reports" };
export const dynamic = "force-dynamic";

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePermission("reports:own");
  const params = parseReportParams(await searchParams);
  const canPick = can(user.role, "reports:view");
  const people = canPick
    ? await db.select({ id: users.id, name: users.name }).from(users).where(eq(users.active, true)).orderBy(asc(users.name))
    : [];
  const report = await getReport(user, params);
  const icons = [BarChart3, CheckCircle2, ListChecks, AlertTriangle];

  return (
    <>
      <PageHeader title="Reports" description={`${report.title} - ${report.range.label} - ${report.scopeLabel}`} />
      <ReportFilters params={params} today={todayISO()} people={people} canPickEmployee={canPick} />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {report.summary.slice(0, 4).map((s, i) => (
          <StatCard key={s.label} label={s.label} value={s.value} icon={icons[i % icons.length]} tone="neutral" />
        ))}
      </div>
      <ReportTable columns={report.columns} rows={report.rows} />
    </>
  );
}
