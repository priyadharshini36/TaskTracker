import { KanbanSquare } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { ModulePlaceholder } from "@/components/module-placeholder";

export const metadata = { title: "Board" };

export default async function BoardPage() {
  await requirePermission("tasks:view");
  return <ModulePlaceholder title="Board" icon={KanbanSquare} description="The drag-and-drop kanban board is delivered by the board module." />;
}
