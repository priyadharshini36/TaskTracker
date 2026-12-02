import { asc } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/domain";
import { Avatar, Badge, Card, PageHeader } from "@/components/ui";

export const metadata = { title: "Team" };

export default async function TeamPage() {
  await requirePermission("tasks:view");
  const people = await db
    .select({ id: users.id, name: users.name, email: users.email, role: users.role, active: users.active })
    .from(users)
    .orderBy(asc(users.name));

  return (
    <>
      <PageHeader title="Team" description={`${people.filter((p) => p.active).length} active members`} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {people.map((p) => (
          <Card key={p.id} className="flex items-center gap-3 p-4">
            <Avatar name={p.name} className="size-10" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{p.name}</p>
              <p className="truncate text-sm text-muted">{p.email}</p>
            </div>
            <Badge tone={p.active ? "accent" : "neutral"}>{p.active ? ROLE_LABEL[p.role] : "Inactive"}</Badge>
          </Card>
        ))}
      </div>
    </>
  );
}
