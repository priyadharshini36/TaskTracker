import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { can, isOverdue, ROLE_LABEL, todayISO } from "@/lib/domain";
import { getAssignableTasks, getMember, getMemberTasks, listAllUsers } from "@/lib/team/queries";
import { summarizeTasks } from "@/lib/team/workload";
import {
  Avatar, Badge, Card, CardHeader, EmptyState, OverdueBadge, PageHeader, PriorityBadge, ProgressBar, StatusBadge,
} from "@/components/ui";
import { WorkloadSummary } from "@/components/team/workload-bars";
import { BulkAssignButton } from "@/components/team/bulk-assign";

export const metadata = { title: "Team member" };

export default async function MemberPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("tasks:view");
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const member = await getMember(id);
  if (!member) notFound();

  const today = todayISO();
  const canAssign = can(user.role, "task:assign") && member.active && member.role !== "VIEWER";
  const [list, candidates, everyone] = await Promise.all([
    getMemberTasks(id),
    canAssign ? getAssignableTasks(id) : Promise.resolve([]),
    canAssign ? listAllUsers() : Promise.resolve([]),
  ]);
  const workload = summarizeTasks(list.map((t) => ({ ...t, assignedTo: id })), today);
  const names = new Map(everyone.map((u) => [u.id, u.name]));

  return (
    <>
      <Link href="/team" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-text">
        <ArrowLeft className="size-4" />Team
      </Link>
      <PageHeader
        title={member.name}
        description={member.email}
        actions={canAssign ? (
          <BulkAssignButton
            assigneeId={member.id}
            assigneeName={member.name}
            tasks={candidates.map((t) => ({
              id: t.id, taskNo: t.taskNo, title: t.title, priority: t.priority, dueDate: t.dueDate,
              currentAssignee: t.assignedTo ? names.get(t.assignedTo) ?? null : null,
            }))}
          />
        ) : null}
      />
      <Card className="mb-6 p-5">
        <div className="mb-4 flex items-center gap-3">
          <Avatar name={member.name} className="size-10" />
          <Badge tone="accent">{ROLE_LABEL[member.role]}</Badge>
          {!member.active ? <Badge>Inactive</Badge> : null}
        </div>
        <WorkloadSummary w={workload} />
      </Card>
      <Card>
        <CardHeader title="Assigned tasks" description={`${list.length} total`} />
        {list.length === 0 ? (
          <EmptyState title="No tasks assigned" description="Tasks assigned to this person will appear here." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted">
                  <th className="px-4 py-3 font-medium">Task</th>
                  <th className="px-4 py-3 font-medium">Priority</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Due</th>
                  <th className="w-40 px-4 py-3 font-medium">Progress</th>
                </tr>
              </thead>
              <tbody>
                {list.map((t) => (
                  <tr key={t.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-3">
                      <Link href={`/tasks/${t.id}`} className="font-medium hover:text-accent">
                        <span className="text-muted">{t.taskNo}</span> {t.title}
                      </Link>
                    </td>
                    <td className="px-4 py-3"><PriorityBadge priority={t.priority} /></td>
                    <td className="px-4 py-3"><StatusBadge status={t.status} /></td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {t.dueDate ?? "-"} {isOverdue(t, today) ? <OverdueBadge /> : null}
                    </td>
                    <td className="px-4 py-3"><ProgressBar value={t.status === "COMPLETED" ? 100 : t.percentComplete} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
