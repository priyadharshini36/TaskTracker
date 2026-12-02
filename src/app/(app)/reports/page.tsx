import { BarChart3 } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { ModulePlaceholder } from "@/components/module-placeholder";

export const metadata = { title: "Reports" };

export default async function ReportsPage() {
  await requireRole("ADMIN", "MANAGER");
  return <ModulePlaceholder title="Reports" icon={BarChart3} description="Charts and Excel/PDF exports are delivered by the reports module." />;
}
