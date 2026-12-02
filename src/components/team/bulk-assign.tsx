"use client";

import { useMemo, useState, useTransition } from "react";
import { UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { Modal } from "../modal";
import { Button, PriorityBadge } from "../ui";
import { useToast } from "../toast";
import { bulkAssignAction } from "@/lib/team-actions";
import type { TaskPriority } from "@/lib/domain";

export interface AssignableTask {
  id: number; taskNo: string; title: string; priority: TaskPriority; dueDate: string | null; currentAssignee: string | null;
}

/** Button + modal to assign several open tasks to one member at once. */
export function BulkAssignButton({
  assigneeId, assigneeName, tasks,
}: { assigneeId: number; assigneeName: string; tasks: AssignableTask[] }) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [q, setQ] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const toast = useToast();

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return needle ? tasks.filter((t) => `${t.taskNo} ${t.title}`.toLowerCase().includes(needle)) : tasks;
  }, [tasks, q]);

  function toggle(id: number) {
    setPicked((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }
  const allVisible = visible.length > 0 && visible.every((t) => picked.has(t.id));
  function toggleAll() {
    setPicked((cur) => {
      const next = new Set(cur);
      for (const t of visible) { if (allVisible) next.delete(t.id); else next.add(t.id); }
      return next;
    });
  }

  function close() { setOpen(false); setPicked(new Set()); setQ(""); }

  function submit() {
    start(async () => {
      const res = await bulkAssignAction(assigneeId, [...picked]);
      if (res.ok) {
        toast.success(res.message ?? "Assigned");
        close();
        router.refresh();
      } else {
        toast.error(res.message ?? "Could not assign tasks");
      }
    });
  }

  return (
    <>
      <Button icon={UserPlus} onClick={() => setOpen(true)}>Assign tasks</Button>
      <Modal open={open} onClose={close} size="lg" title={`Assign tasks to ${assigneeName}`}
        description="Closed tasks are not listed. Selected tasks are reassigned and the member is notified."
        footer={<>
          <Button variant="secondary" onClick={close}>Cancel</Button>
          <Button loading={pending} disabled={picked.size === 0} onClick={submit}>
            Assign {picked.size > 0 ? `${picked.size} ` : ""}{picked.size === 1 ? "task" : "tasks"}
          </Button>
        </>}>
        {tasks.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted">There are no open tasks available to assign.</p>
        ) : (
          <div className="space-y-3">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by number or title"
              aria-label="Search tasks"
              className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm focus:border-accent focus:outline-none" />
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" className="size-4" checked={allVisible} onChange={toggleAll} />
              Select all shown ({visible.length})
            </label>
            <ul className="divide-y divide-border rounded-lg border border-border">
              {visible.map((t) => (
                <li key={t.id}>
                  <label className="flex cursor-pointer items-start gap-3 px-3 py-2.5 hover:bg-surface-2">
                    <input type="checkbox" className="mt-1 size-4" checked={picked.has(t.id)} onChange={() => toggle(t.id)} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{t.taskNo} · {t.title}</span>
                      <span className="block text-xs text-muted">
                        {t.currentAssignee ? `Now: ${t.currentAssignee}` : "Unassigned"}{t.dueDate ? ` · due ${t.dueDate}` : ""}
                      </span>
                    </span>
                    <PriorityBadge priority={t.priority} />
                  </label>
                </li>
              ))}
              {visible.length === 0 ? <li className="px-3 py-4 text-center text-sm text-muted">No matching tasks.</li> : null}
            </ul>
          </div>
        )}
      </Modal>
    </>
  );
}
