"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Select } from "@/components/form";
import { useToast } from "@/components/toast";
import { changeStatusAction } from "@/lib/activity-actions";
import { STATUS_LABEL, type Role, type TaskStatus } from "@/lib/domain";
import { allowedNextStatuses } from "@/lib/activity/status";
import { StatusBadge } from "@/components/ui";

/** Compact status dropdown for lists. Only offers transitions the role may make. */
export function QuickStatus({
  taskId, status, role, editable,
}: { taskId: number; status: TaskStatus; role: Role; editable: boolean }) {
  const [pending, start] = useTransition();
  const [value, setValue] = useState(status);
  const toast = useToast();
  const router = useRouter();
  const options = allowedNextStatuses(role, status);

  if (!editable || options.length === 0) return <StatusBadge status={status} />;

  function onChange(next: TaskStatus) {
    const prev = value;
    setValue(next);
    start(async () => {
      const res = await changeStatusAction({ taskId, status: next });
      if (res.ok) {
        toast.success(res.message ?? "Status updated");
      } else {
        setValue(prev);
        toast.error(res.message ?? "Could not update status");
      }
      router.refresh();
    });
  }

  return (
    <Select
      aria-label="Change status"
      className="h-8 w-36 py-0 text-xs"
      disabled={pending}
      value={value}
      onChange={(e) => onChange(e.target.value as TaskStatus)}
    >
      <option value={status}>{STATUS_LABEL[status]}</option>
      {options.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
    </Select>
  );
}
