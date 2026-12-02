"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { formatDistanceToNow } from "date-fns";
import { BellOff, CheckCheck } from "lucide-react";
import { Badge, Button, Card, EmptyState } from "../ui";
import { useToast } from "../toast";
import { cn } from "@/lib/cn";
import { markAllReadAction, markReadAction } from "@/lib/notification-actions";
import { NOTIFICATION_LABEL } from "@/lib/notifications/rules";

export interface NotificationItem {
  id: number; type: string; message: string; taskId: number | null; read: boolean; createdAt: string;
}

const TONE = {
  ASSIGNED: "accent", REASSIGNED: "info", STATUS_CHANGED: "neutral", COMPLETED: "success",
  COMMENT: "neutral", DUE_SOON: "warning", OVERDUE: "danger",
} as const;

export function NotificationList({ items }: { items: NotificationItem[] }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const unread = items.filter((n) => !n.read).length;
  const shown = unreadOnly ? items.filter((n) => !n.read) : items;
  const tabs: [string, boolean][] = [["All", false], ["Unread (" + unread + ")", true]];

  function run(fn: () => Promise<{ ok: boolean; message?: string }>) {
    start(async () => {
      const res = await fn();
      if (!res.ok) toast.error(res.message ?? "Something went wrong.");
      else if (res.message) toast.success(res.message);
      router.refresh();
    });
  }

  return (
    <Card>
      <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3">
        <div className="flex gap-1" role="tablist" aria-label="Filter">
          {tabs.map(([label, v]) => (
            <button key={label} type="button" role="tab" aria-selected={unreadOnly === v} onClick={() => setUnreadOnly(v)}
              className={cn("rounded-lg px-3 py-1.5 text-sm font-medium", unreadOnly === v ? "bg-accent/10 text-accent" : "text-muted hover:bg-surface-2")}>
              {label}
            </button>
          ))}
        </div>
        <Button size="sm" variant="secondary" icon={CheckCheck} disabled={unread === 0} loading={pending}
          onClick={() => run(() => markAllReadAction())}>Mark all read</Button>
      </div>
      {shown.length === 0 ? (
        <EmptyState icon={BellOff} title="You are all caught up" description="Assignments, status changes and deadlines will show up here." />
      ) : (
        <ul className="divide-y divide-border">
          {shown.map((n) => (
            <li key={n.id} className={cn("flex items-start gap-3 px-5 py-3", !n.read && "bg-accent/5")}>
              <span className={cn("mt-2 size-2 shrink-0 rounded-full", n.read ? "bg-transparent" : "bg-accent")} aria-label={n.read ? "Read" : "Unread"} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={TONE[n.type as keyof typeof TONE] ?? "neutral"}>{NOTIFICATION_LABEL[n.type] ?? n.type}</Badge>
                  <span className="text-xs text-muted">{formatDistanceToNow(new Date(n.createdAt), { addSuffix: true })}</span>
                </div>
                <p className="mt-1 text-sm">
                  {n.taskId ? (
                    <Link href={"/tasks/" + n.taskId} className="hover:underline" onClick={() => { if (!n.read) void markReadAction(n.id); }}>{n.message}</Link>
                  ) : n.message}
                </p>
              </div>
              {!n.read ? (
                <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => markReadAction(n.id))}>Mark read</Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
