"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { CheckSquare, LogOut, Menu, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { NAV_ITEMS } from "@/lib/nav";
import { can, ROLE_LABEL, type Role } from "@/lib/domain";
import { logoutAction } from "@/lib/auth-actions";
import { Avatar } from "./ui";
import { ToastProvider } from "./toast";
import { NotificationBell } from "./notifications/notification-bell";

export interface ShellUser { name: string; email: string; role: Role }

export function AppShell({
  user, unread, children,
}: { user: ShellUser; unread: number; children: ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const items = NAV_ITEMS.filter((i) => !i.requires || can(user.role, i.requires));

  const nav = (
    <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Main">
      {items.map(({ href, label, icon: Icon }) => {
        const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
        return (
          <Link key={href} href={href} onClick={() => setOpen(false)} aria-current={active ? "page" : undefined}
            className={cn("flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition",
              active ? "bg-accent/10 text-accent" : "text-muted hover:bg-surface-2 hover:text-text")}>
            <Icon className="size-5" />
            <span className="flex-1">{label}</span>
            {href === "/notifications" && unread > 0 ? (
              <span className="rounded-full bg-danger px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">{unread > 99 ? "99+" : unread}</span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center gap-2 border-b border-border px-5">
        <span className="inline-flex size-8 items-center justify-center rounded-lg bg-accent text-accent-fg"><CheckSquare className="size-5" /></span>
        <span className="text-base font-semibold">Task Tracker</span>
      </div>
      {nav}
      <div className="border-t border-border p-3">
        <div className="flex items-center gap-3 rounded-lg px-2 py-2">
          <Avatar name={user.name} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{user.name}</p>
            <p className="truncate text-xs text-muted">{ROLE_LABEL[user.role]}</p>
          </div>
          <form action={logoutAction}>
            <button type="submit" aria-label="Sign out" title="Sign out" className="rounded-md p-1.5 text-muted hover:bg-surface-2 hover:text-text">
              <LogOut className="size-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );

  return (
    <ToastProvider>
      <div className="min-h-screen lg:grid lg:grid-cols-[16rem_1fr]">
        <aside className="sticky top-0 hidden h-screen border-r border-border bg-surface lg:block">{sidebar}</aside>

        <div className="flex min-w-0 flex-col">
          <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-surface px-4 lg:hidden">
            <button type="button" onClick={() => setOpen(true)} aria-label="Open menu" className="rounded-md p-1.5 hover:bg-surface-2">
              <Menu className="size-5" />
            </button>
            <span className="flex-1 font-semibold">Task Tracker</span>
            <NotificationBell unread={unread} />
          </header>
          <div className="hidden h-14 items-center justify-end border-b border-border bg-surface px-8 lg:flex">
            <NotificationBell unread={unread} />
          </div>
          <main id="main" tabIndex={-1} className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
        </div>

        {open ? (
          <div className="fixed inset-0 z-40 lg:hidden">
            <div className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
            <div className="absolute inset-y-0 left-0 w-64 border-r border-border bg-surface shadow-xl">
              <button type="button" onClick={() => setOpen(false)} aria-label="Close menu" className="absolute right-2 top-4 rounded-md p-1 text-muted hover:bg-surface-2">
                <X className="size-5" />
              </button>
              {sidebar}
            </div>
          </div>
        ) : null}
      </div>
    </ToastProvider>
  );
}
