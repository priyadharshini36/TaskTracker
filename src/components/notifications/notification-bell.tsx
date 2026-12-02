"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { Bell } from "lucide-react";
import { cn } from "@/lib/cn";
import { markAllReadAction, markReadAction, recentNotificationsAction, type RecentNotification } from "@/lib/notification-actions";

/** Header bell: unread count badge plus a dropdown of the latest notifications. */
export function NotificationBell({ unread }: { unread: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<RecentNotification[] | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    recentNotificationsAction().then((r) => { if (!cancelled) setItems(r); }).catch(() => { if (!cancelled) setItems([]); });
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { cancelled = true; document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open, unread]);

  async function readAll() {
    await markAllReadAction();
    setItems((cur) => cur?.map((n) => ({ ...n, read: true })) ?? cur);
    router.refresh();
  }

  async function openItem(n: RecentNotification) {
    setOpen(false);
    if (!n.read) { await markReadAction(n.id); router.refresh(); }
  }

  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="true" aria-expanded={open}
        aria-label={unread > 0 ? "Notifications, " + unread + " unread" : "Notifications"}
        className="relative rounded-md p-2 text-muted hover:bg-surface-2 hover:text-text">
        <Bell className="size-5" />
        {unread > 0 ? (
          <span className="absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-danger px-1 text-center text-[10px] font-semibold leading-4 text-white">{unread > 99 ? "99+" : unread}</span>
        ) : null}
      </button>
      {open ? (
        <div className="absolute right-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-surface shadow-xl">
          <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
            <span className="text-sm font-semibold">Notifications</span>
            <button type="button" onClick={readAll} disabled={unread === 0} className="text-xs font-medium text-accent disabled:text-muted">Mark all read</button>
          </div>
          <ul className="max-h-80 divide-y divide-border overflow-y-auto">
            {items === null ? <li className="px-4 py-6 text-center text-sm text-muted">Loading...</li>
              : items.length === 0 ? <li className="px-4 py-6 text-center text-sm text-muted">Nothing yet</li>
              : items.map((n) => (
                <li key={n.id}>
                  <Link href={n.taskId ? "/tasks/" + n.taskId : "/notifications"} onClick={() => openItem(n)}
                    className={cn("flex gap-2 px-4 py-2.5 hover:bg-surface-2", !n.read && "bg-accent/5")}>
                    <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.read ? "bg-transparent" : "bg-accent")} />
                    <span className="min-w-0">
                      <span className="block text-sm">{n.message}</span>
                      <span className="text-xs text-muted">{formatDistanceToNow(new Date(n.createdAt), { addSuffix: true })}</span>
                    </span>
                  </Link>
                </li>
              ))}
          </ul>
          <Link href="/notifications" onClick={() => setOpen(false)} className="block border-t border-border px-4 py-2.5 text-center text-sm font-medium text-accent hover:bg-surface-2">View all</Link>
        </div>
      ) : null}
    </div>
  );
}
