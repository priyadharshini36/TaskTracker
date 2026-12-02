"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  DndContext, DragOverlay, KeyboardSensor, PointerSensor, useDraggable, useDroppable, useSensor, useSensors,
  type DragEndEvent, type DragStartEvent,
} from "@dnd-kit/core";
import { GripVertical } from "lucide-react";
import { useToast } from "@/components/toast";
import { OverdueBadge, PriorityBadge, ProgressBar } from "@/components/ui";
import { cn } from "@/lib/cn";
import { changeStatusAction } from "@/lib/activity-actions";
import { isOverdue, STATUSES, STATUS_LABEL, type Role, type TaskStatus } from "@/lib/domain";
import { canDrop } from "@/lib/tracking/drop";
import type { TrackedTask } from "@/lib/tracking/search";

type Card = TrackedTask;

function TaskCard({ task, role, overlay }: { task: Card; role: Role; overlay?: boolean }) {
  const movable = task.canEdit && STATUSES.some((s) => canDrop(role, task, s));
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: task.id, disabled: !movable || overlay });
  return (
    <div ref={setNodeRef}
      className={cn(
        "rounded-lg border border-border bg-surface p-3 shadow-sm",
        isDragging && !overlay && "opacity-40",
        overlay && "rotate-1 shadow-lg",
      )}>
      <div className="flex items-start gap-2">
        {movable ? (
          <button type="button" aria-label={`Drag ${task.taskNo}`} {...attributes} {...listeners}
            className="mt-0.5 cursor-grab touch-none text-muted hover:text-text active:cursor-grabbing">
            <GripVertical className="size-4" />
          </button>
        ) : null}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-xs text-muted">{task.taskNo}</span>
            <PriorityBadge priority={task.priority} />
            {isOverdue(task) ? <OverdueBadge /> : null}
          </div>
          <Link href={`/tasks/${task.id}`} className="mt-1 block text-sm font-medium hover:text-accent hover:underline">{task.title}</Link>
          <p className="mt-1 text-xs text-muted">
            {task.assignedToName ?? "Unassigned"}{task.dueDate ? ` · due ${task.dueDate}` : ""}
          </p>
          <ProgressBar className="mt-2" value={task.percentComplete} />
        </div>
      </div>
    </div>
  );
}

function Column({
  status, tasks, role, dragging,
}: { status: TaskStatus; tasks: Card[]; role: Role; dragging: Card | null }) {
  const allowed = dragging ? canDrop(role, dragging, status) : false;
  const { setNodeRef, isOver } = useDroppable({ id: status, disabled: !allowed });
  return (
    <section ref={setNodeRef} aria-label={STATUS_LABEL[status]}
      className={cn(
        "flex w-72 shrink-0 flex-col rounded-xl border bg-surface-2/60 transition",
        allowed && "border-accent/60", allowed && isOver && "bg-accent/10",
        dragging && !allowed && dragging.status !== status && "opacity-50",
        !dragging && "border-border",
      )}>
      <header className="flex items-center justify-between px-3 py-2.5">
        <h2 className="text-sm font-semibold">{STATUS_LABEL[status]}</h2>
        <span className="rounded-full bg-surface px-2 py-0.5 text-xs tabular-nums text-muted">{tasks.length}</span>
      </header>
      <div className="flex max-h-[68vh] min-h-24 flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2">
        {tasks.map((t) => <TaskCard key={t.id} task={t} role={role} />)}
        {tasks.length === 0 ? <p className="px-2 py-4 text-center text-xs text-muted">No tasks</p> : null}
      </div>
    </section>
  );
}

export function KanbanBoard({ tasks, role }: { tasks: Card[]; role: Role }) {
  const [items, setItems] = useState(tasks);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  );

  useEffect(() => setItems(tasks), [tasks]);

  const active = items.find((t) => t.id === activeId) ?? null;

  function onDragStart(e: DragStartEvent) {
    setActiveId(Number(e.active.id));
  }

  function onDragEnd(e: DragEndEvent) {
    setActiveId(null);
    if (!e.over) return;
    const task = items.find((t) => t.id === Number(e.active.id));
    const to = e.over.id as TaskStatus;
    if (!task || !canDrop(role, task, to)) return;
    const prev = items;
    setItems((cur) => cur.map((t) => (t.id === task.id ? { ...t, status: to } : t)));
    start(async () => {
      const res = await changeStatusAction({ taskId: task.id, status: to });
      if (res.ok) toast.success(res.message ?? "Status updated");
      else {
        setItems(prev);
        toast.error(res.message ?? "Could not update status");
      }
      router.refresh();
    });
  }

  return (
    <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setActiveId(null)}>
      <div className="flex gap-3 overflow-x-auto pb-3">
        {STATUSES.map((s) => (
          <Column key={s} status={s} role={role} dragging={active}
            tasks={items.filter((t) => t.status === s)} />
        ))}
      </div>
      <DragOverlay>{active ? <TaskCard task={active} role={role} overlay /> : null}</DragOverlay>
    </DndContext>
  );
}
