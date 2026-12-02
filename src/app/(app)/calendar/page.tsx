import { CalendarDays } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { ModulePlaceholder } from "@/components/module-placeholder";

export const metadata = { title: "Calendar" };

export default async function CalendarPage() {
  await requirePermission("tasks:view");
  return <ModulePlaceholder title="Calendar" icon={CalendarDays} description="The due-date calendar is delivered by the calendar module." />;
}
