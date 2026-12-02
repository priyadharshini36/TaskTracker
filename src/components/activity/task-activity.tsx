"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Download, Eye, FileText, MessageSquare, Paperclip, Trash2, Upload } from "lucide-react";
import { Button, Card, CardHeader, EmptyState, ProgressBar, StatusBadge } from "@/components/ui";
import { Field, Select, Textarea } from "@/components/form";
import { useToast } from "@/components/toast";
import {
  addCommentAction, changeStatusAction, deleteAttachmentAction, deleteCommentAction,
  updateProgressAction, uploadAttachmentAction,
} from "@/lib/activity-actions";
import { STATUS_LABEL, type Role, type TaskStatus } from "@/lib/domain";
import { allowedNextStatuses } from "@/lib/activity/status";
import {
  ALLOWED_EXTENSIONS, formatBytes, isInlineSafe, MAX_ATTACHMENT_BYTES,
} from "@/lib/activity/attachments";
import type { ActionState } from "@/lib/action-state";

export interface HistoryItem {
  id: number; fromStatus: TaskStatus | null; toStatus: TaskStatus; by: string | null; note: string | null; at: string;
}
export interface CommentItem { id: number; authorId: number | null; author: string | null; body: string; at: string }
export interface AttachmentItem {
  id: number; fileName: string; size: number; mime: string; uploaderId: number | null; uploader: string | null; at: string;
}

const fmt = (iso: string) => new Date(iso).toLocaleString();

/** Runs an action, toasts the outcome and refreshes server data. */
function useRunner() {
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  function run(fn: () => Promise<ActionState>, onOk?: () => void) {
    start(async () => {
      const res = await fn();
      if (res.ok) {
        toast.success(res.message ?? "Saved");
        onOk?.();
      } else {
        toast.error(res.message ?? "Something went wrong");
      }
      router.refresh();
    });
  }
  return { pending, run };
}

// ───────────────────────────────────────────────────────────── status + progress
export function StatusPanel({
  taskId, status, percent, role, canEdit,
}: { taskId: number; status: TaskStatus; percent: number; role: Role; canEdit: boolean }) {
  const { pending, run } = useRunner();
  const options = allowedNextStatuses(role, status);
  const [next, setNext] = useState<TaskStatus | "">("");
  const [note, setNote] = useState("");
  const [pct, setPct] = useState(percent);
  const closed = status === "COMPLETED" || status === "CANCELLED";

  return (
    <Card>
      <CardHeader title="Status and progress" />
      <div className="space-y-4 px-5 py-4">
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted">Current status</span>
          <StatusBadge status={status} />
        </div>
        {canEdit ? (
          <>
            {options.length > 0 ? (
              <div className="space-y-2">
                <Field label="Move to" htmlFor="next-status">
                  <Select id="next-status" value={next} onChange={(e) => setNext(e.target.value as TaskStatus)}>
                    <option value="">Select a status...</option>
                    {options.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                  </Select>
                </Field>
                <Field label="Note (optional)" htmlFor="status-note">
                  <Textarea id="status-note" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
                </Field>
                <Button loading={pending} disabled={!next} onClick={() =>
                  run(() => changeStatusAction({ taskId, status: next as TaskStatus, note }), () => { setNext(""); setNote(""); })}>
                  Update status
                </Button>
              </div>
            ) : (
              <p className="text-xs text-muted">No status changes available for your role.</p>
            )}
            <div className="border-t border-border pt-4">
              <label htmlFor="pct" className="mb-1 block text-sm font-medium">Percent complete</label>
              {closed ? (
                <>
                  <ProgressBar value={percent} />
                  <p className="mt-1 text-xs text-muted">Reopen the task to change progress.</p>
                </>
              ) : (
                <div className="flex items-center gap-3">
                  <input id="pct" type="range" min={0} max={100} step={5} value={pct} className="w-full accent-[var(--color-accent)]"
                    onChange={(e) => setPct(Number(e.target.value))} />
                  <span className="w-10 text-right text-sm tabular-nums">{pct}%</span>
                  <Button size="sm" variant="secondary" loading={pending} disabled={pct === percent}
                    onClick={() => run(() => updateProgressAction({ taskId, percent: pct }))}>Save</Button>
                </div>
              )}
            </div>
          </>
        ) : null}
      </div>
    </Card>
  );
}

// ───────────────────────────────────────────────────────────── history
export function StatusTimeline({ items }: { items: HistoryItem[] }) {
  return (
    <Card>
      <CardHeader title="Status history" />
      {items.length === 0 ? (
        <p className="px-5 py-4 text-sm text-muted">No status changes yet.</p>
      ) : (
        <ol className="space-y-5 px-5 py-4">
          {items.map((h) => (
            <li key={h.id} className="relative pl-6">
              <span className="absolute left-0 top-1.5 size-2.5 rounded-full bg-accent" />
              <span className="absolute left-[4px] top-4 h-[calc(100%+0.75rem)] w-px bg-border" aria-hidden />
              <div className="flex flex-wrap items-center gap-2 text-sm">
                {h.fromStatus ? (
                  <>
                    <StatusBadge status={h.fromStatus} />
                    <span className="text-muted">to</span>
                  </>
                ) : (
                  <span className="text-muted">Created as</span>
                )}
                <StatusBadge status={h.toStatus} />
              </div>
              <p className="mt-1 text-xs text-muted">{h.by ?? "System"} · {fmt(h.at)}</p>
              {h.note ? <p className="mt-1 text-sm">{h.note}</p> : null}
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

// ───────────────────────────────────────────────────────────── comments
export function Comments({
  taskId, items, canComment, userId, canModerate,
}: { taskId: number; items: CommentItem[]; canComment: boolean; userId: number; canModerate: boolean }) {
  const { pending, run } = useRunner();
  const [body, setBody] = useState("");
  return (
    <Card>
      <CardHeader title={`Comments (${items.length})`} />
      <div className="space-y-4 px-5 py-4">
        {items.length === 0 ? (
          <EmptyState icon={MessageSquare} title="No comments yet" description="Share an update or ask a question." />
        ) : (
          <ul className="space-y-4">
            {items.map((c) => (
              <li key={c.id} className="rounded-lg bg-surface-2 p-3 text-sm">
                <div className="mb-1 flex items-center justify-between gap-2 text-xs text-muted">
                  <span><span className="font-medium text-text">{c.author ?? "Former user"}</span> · {fmt(c.at)}</span>
                  {c.authorId === userId || canModerate ? (
                    <button type="button" aria-label="Delete comment" className="hover:text-danger"
                      onClick={() => run(() => deleteCommentAction(c.id))}>
                      <Trash2 className="size-4" />
                    </button>
                  ) : null}
                </div>
                <p className="whitespace-pre-wrap break-words">{c.body}</p>
              </li>
            ))}
          </ul>
        )}
        {canComment ? (
          <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); run(() => addCommentAction({ taskId, body }), () => setBody("")); }}>
            <Textarea aria-label="Add a comment" rows={3} maxLength={4000} placeholder="Write a comment or progress update..."
              value={body} onChange={(e) => setBody(e.target.value)} />
            <Button type="submit" loading={pending} disabled={!body.trim()}>Post comment</Button>
          </form>
        ) : null}
      </div>
    </Card>
  );
}

// ───────────────────────────────────────────────────────────── attachments
export function Attachments({
  taskId, items, canUpload, userId, canModerate,
}: { taskId: number; items: AttachmentItem[]; canUpload: boolean; userId: number; canModerate: boolean }) {
  const { pending, run } = useRunner();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);

  function onPick(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_ATTACHMENT_BYTES) {
      toast.error(`Files must be ${MAX_ATTACHMENT_BYTES / 1024 / 1024} MB or smaller.`);
      if (input.current) input.current.value = "";
      return;
    }
    const fd = new FormData();
    fd.set("taskId", String(taskId));
    fd.set("file", file);
    run(() => uploadAttachmentAction(fd), () => { if (input.current) input.current.value = ""; });
  }

  return (
    <Card>
      <CardHeader title={`Attachments (${items.length})`}
        action={canUpload ? (
          <>
            <input ref={input} type="file" className="hidden" accept={ALLOWED_EXTENSIONS.map((e) => `.${e}`).join(",")}
              onChange={(e) => onPick(e.target.files?.[0])} />
            <Button size="sm" variant="secondary" icon={Upload} loading={pending} onClick={() => input.current?.click()}>Upload</Button>
          </>
        ) : undefined} />
      {items.length === 0 ? (
        <EmptyState icon={Paperclip} title="No attachments" description={`Up to ${MAX_ATTACHMENT_BYTES / 1024 / 1024} MB per file.`} />
      ) : (
        <ul className="divide-y divide-border">
          {items.map((a) => (
            <li key={a.id} className="flex items-center gap-3 px-5 py-3 text-sm">
              <FileText className="size-5 shrink-0 text-muted" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{a.fileName}</p>
                <p className="text-xs text-muted">{formatBytes(a.size)} · {a.uploader ?? "Unknown"} · {fmt(a.at)}</p>
              </div>
              {isInlineSafe(a.mime) ? (
                <a href={`/api/attachments/${a.id}?inline=1`} target="_blank" rel="noopener noreferrer"
                  aria-label={`Preview ${a.fileName}`} className="text-muted hover:text-text"><Eye className="size-4" /></a>
              ) : null}
              <a href={`/api/attachments/${a.id}`} aria-label={`Download ${a.fileName}`} className="text-muted hover:text-text">
                <Download className="size-4" />
              </a>
              {canModerate || (a.uploaderId === userId && canUpload) ? (
                <button type="button" aria-label={`Delete ${a.fileName}`} className="text-muted hover:text-danger"
                  onClick={() => { if (window.confirm(`Delete ${a.fileName}?`)) run(() => deleteAttachmentAction(a.id)); }}>
                  <Trash2 className="size-4" />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
