import { requireRole } from "@/lib/auth";
import { listAllUsers } from "@/lib/team/queries";
import { PageHeader } from "@/components/ui";
import { UserAdmin } from "@/components/team/user-admin";

export const metadata = { title: "Manage users" };

export default async function UsersAdminPage() {
  const me = await requireRole("ADMIN");
  const users = await listAllUsers();
  return (
    <>
      <PageHeader title="Manage users" description="Add people, assign roles, deactivate accounts and reset passwords." />
      <UserAdmin
        selfId={me.id}
        users={users.map((u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, active: u.active }))}
      />
    </>
  );
}
