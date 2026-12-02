"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "./ui";
import { Modal } from "./modal";
import { useToast } from "./toast";
import { deleteTaskAction } from "@/lib/task-actions";

export function DeleteTaskButton({ taskId, taskNo }: { taskId: number; taskNo: string }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  const toast = useToast();

  function confirm() {
    start(async () => {
      const res = await deleteTaskAction(taskId);
      if (res.ok) {
        toast.success(res.message ?? "Deleted");
        router.push("/tasks");
        router.refresh();
      } else {
        toast.error(res.message ?? "Could not delete the task");
        setOpen(false);
      }
    });
  }

  return (
    <>
      <Button variant="secondary" icon={Trash2} onClick={() => setOpen(true)}>Delete</Button>
      <Modal open={open} onClose={() => setOpen(false)} size="sm" title={`Delete ${taskNo}?`}
        description="This permanently removes the task, its history, comments and attachments."
        footer={<>
          <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="danger" loading={pending} onClick={confirm}>Delete task</Button>
        </>}>
        <p className="text-sm text-muted">This cannot be undone.</p>
      </Modal>
    </>
  );
}
