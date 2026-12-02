import Link from "next/link";
import { AlertTriangle, CheckCircle2, ListChecks, Settings2 } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { can, ROLE_LABEL } from "@/lib/domain";
import { getTeamWorkload } from "@/lib/team/queries";
import { sumWorkloads } from "@/lib/team/workload";
import { Avatar, Badge, buttonClass, Card, EmptyState, PageHeader, StatCard } from "@/components/ui";
import { WorkloadSummary } from "@/components/team/workload-bars";

export const metadata = { title: "Team" };

export default async function TeamPage() {
  const user = await requirePermission("tasks:view");
  const members = await getTeamWorkload(false);
  const totals = sumWorkloads(members.map((m) => m.workload));
  const canManage = can(user.role, "users:manage");

  return (
    <>
      <PageHeader
        title="Team"
        description={`${members.length} active ${members.length === 1 ? "member" : "members"}`}
        actions={canManage ? (
          <Link href="/team/users" className={buttonClass("secondary")}><Settings2 className="size-4" />Manage users</Link>
        ) : null}
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Open tasks" value={totals.open} icon={ListChecks} tone="info" hint={`${totals.inProgress} in progress`} />
        <StatCard label="Overdue" value={totals.overdue} icon={AlertTriangle} tone={totals.overdue ? "danger" : "neutral"} />
        <StatCard label="Completed" value={totals.completed} icon={CheckCircle2} tone="success" hint={`${totals.progress}% average progress`} />
      </div>
      {members.length === 0 ? (
        <Card><EmptyState title="No team members yet" description="Add users from the user management page." /></Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {members.map((m) => (
            <Link key={m.id} href={`/team/${m.id}`} className="block rounded-xl focus-visible:outline-2 focus-visible:outline-accent">
              <Card className="p-4 transition hover:border-accent/50">
                <div className="mb-4 flex items-center gap-3">
                  <Avatar name={m.name} className="size-10" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{m.name}</p>
                    <p className="truncate text-sm text-muted">{m.email}</p>
                  </div>
                  <Badge tone="accent">{ROLE_LABEL[m.role]}</Badge>
                </div>
                <WorkloadSummary w={m.workload} />
              </Card>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
