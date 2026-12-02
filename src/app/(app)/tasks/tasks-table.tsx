"use client";

import { ListChecks } from "lucide-react";
import { DataTable, type Column } from "@/components/data-table";
import { EmptyState, OverdueBadge, PriorityBadge, ProgressBar, StatusBadge } from "@/components/ui";
import { isOverdue, PRIORITIES, type TaskPriority, type TaskStatus } from "@/lib/domain";

export interface TaskRow {
  id: number;
  taskNo: string;
  title: string;
  priority: TaskPriority;
  status: TaskStatus;
  percentComplete: number;
  dueDate: string | null;
  assigneeName: string | null;
}

const columns: Column<TaskRow>[] = [
  { key: "taskNo", header: "ID", sortValue: (r) => r.taskNo, cell: (r) => <span className="font-mono text-xs text-muted">{r.taskNo}</span> },
  { key: "title", header: "Title", sortValue: (r) => r.title.toLowerCase(), cell: (r) => <span className="font-medium">{r.title}</span> },
  { key: "assignee", header: "Assignee", sortValue: (r) => r.assigneeName ?? "", cell: (r) => r.assigneeName ?? <span className="text-muted">Unassigned</span> },
  { key: "priority", header: "Priority", sortValue: (r) => PRIORITIES.indexOf(r.priority), cell: (r) => <PriorityBadge priority={r.priority} /> },
  { key: "status", header: "Status", sortValue: (r) => r.status, cell: (r) => <StatusBadge status={r.status} /> },
  { key: "progress", header: "Progress", className: "w-40", sortValue: (r) => r.percentComplete, cell: (r) => <ProgressBar value={r.percentComplete} /> },
  {
    key: "due", header: "Due", sortValue: (r) => r.dueDate,
    cell: (r) => (
      <span className="flex items-center gap-2 whitespace-nowrap">
        {r.dueDate ?? <span className="text-muted">-</span>}
        {isOverdue(r) ? <OverdueBadge /> : null}
      </span>
    ),
  },
];

export function TasksTable({ rows }: { rows: TaskRow[] }) {
  return (
    <DataTable columns={columns} rows={rows} rowKey={(r) => r.id}
      empty={<EmptyState icon={ListChecks} title="No tasks yet" description="Tasks you create or are assigned will appear here." />} />
  );
}
