import {
  Bell, CalendarDays, KanbanSquare, LayoutDashboard, ListChecks, BarChart3, Users, type LucideIcon,
} from "lucide-react";
import type { Permission } from "./domain";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Hide the item unless the role holds this permission. */
  requires?: Permission;
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/tasks", label: "Tasks", icon: ListChecks },
  { href: "/board", label: "Board", icon: KanbanSquare },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/team", label: "Team", icon: Users },
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/reports", label: "Reports", icon: BarChart3, requires: "reports:view" },
];
