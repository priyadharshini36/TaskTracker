import type { LucideIcon } from "lucide-react";
import { Card, EmptyState, PageHeader } from "./ui";

/** Shown by routes whose feature module has not been built yet. */
export function ModulePlaceholder({ title, icon, description }: { title: string; icon: LucideIcon; description: string }) {
  return (
    <>
      <PageHeader title={title} />
      <Card><EmptyState icon={icon} title={`${title} is coming soon`} description={description} /></Card>
    </>
  );
}
