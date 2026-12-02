"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { Modal } from "./modal";
import { Field, Input, Select, Textarea } from "./form";
import { Button } from "./ui";
import { useToast } from "./toast";
import { createTaskAction, updateTaskAction, type TaskActionState } from "@/lib/task-actions";
import { PRIORITIES, PRIORITY_LABEL, type TaskPriority } from "@/lib/domain";

export interface AssigneeOption { id: number; name: string }
export interface TaskFormValues {
  id: number;
  title: string;
  description: string;
  priority: TaskPriority;
  startDate: string | null;
  dueDate: string | null;
  assignedTo: number | null;
  percentComplete: number;
}

/** Button + modal for creating (no `task`) or editing a task. */
export function TaskFormButton({
  task, assignees, canAssign, selfId,
}: {
  task?: TaskFormValues;
  assignees: AssigneeOption[];
  canAssign: boolean;
  selfId: number;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant={task ? "secondary" : "primary"} icon={task ? Pencil : Plus} onClick={() => setOpen(true)}>
        {task ? "Edit" : "New task"}
      </Button>
      {open ? (
        <TaskFormModal task={task} assignees={assignees} canAssign={canAssign} selfId={selfId} onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
}

function TaskFormModal({
  task, assignees, canAssign, selfId, onClose,
}: { task?: TaskFormValues; assignees: AssigneeOption[]; canAssign: boolean; selfId: number; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const action = task ? updateTaskAction : createTaskAction;
  const [state, formAction, pending] = useActionState<TaskActionState, FormData>(action, { ok: false });
  const handled = useRef<TaskActionState | null>(null);
  const err = state.fieldErrors ?? {};

  useEffect(() => {
    if (handled.current === state) return;
    handled.current = state;
    if (state.ok) {
      toast.success(state.message ?? "Saved");
      onClose();
      router.refresh();
    } else if (state.message) {
      toast.error(state.message);
    }
  }, [state, toast, router, onClose]);

  const formId = "task-form";
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={task ? "Edit task" : "New task"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" form={formId} loading={pending}>{task ? "Save changes" : "Create task"}</Button>
        </>
      }
    >
      <form id={formId} action={formAction} className="grid gap-4 sm:grid-cols-2">
        {task ? <input type="hidden" name="id" value={task.id} /> : null}
        <Field label="Title" htmlFor="tf-title" error={err.title} className="sm:col-span-2">
          <Input id="tf-title" name="title" defaultValue={task?.title} maxLength={200} required autoFocus />
        </Field>
        <Field label="Description" htmlFor="tf-desc" error={err.description} className="sm:col-span-2">
          <Textarea id="tf-desc" name="description" defaultValue={task?.description} />
        </Field>
        <Field label="Priority" htmlFor="tf-prio" error={err.priority}>
          <Select id="tf-prio" name="priority" defaultValue={task?.priority ?? "MEDIUM"}>
            {PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>)}
          </Select>
        </Field>
        <Field label="Assignee" htmlFor="tf-assignee" error={err.assignedTo}
          hint={canAssign ? undefined : "Members can only assign tasks to themselves."}>
          {/* Disabled controls are not submitted; the server enforces the rule regardless. */}
          <Select id="tf-assignee" name="assignedTo" defaultValue={String(task ? task.assignedTo ?? "" : selfId)} disabled={!canAssign}>
            <option value="">Unassigned</option>
            {assignees.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </Select>
        </Field>
        <Field label="Start date" htmlFor="tf-start" error={err.startDate}>
          <Input id="tf-start" name="startDate" type="date" defaultValue={task?.startDate ?? ""} />
        </Field>
        <Field label="Due date" htmlFor="tf-due" error={err.dueDate}>
          <Input id="tf-due" name="dueDate" type="date" defaultValue={task?.dueDate ?? ""} />
        </Field>
        <Field label="Completion (%)" htmlFor="tf-pct" error={err.percentComplete}>
          <Input id="tf-pct" name="percentComplete" type="number" min={0} max={100} step={1} defaultValue={task?.percentComplete ?? 0} />
        </Field>
      </form>
    </Modal>
  );
}
