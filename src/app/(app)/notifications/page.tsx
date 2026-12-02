import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { notifications } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { NotificationList } from "@/components/notifications/notification-list";

export const metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const user = await requireUser();
  const rows = await db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, user.id))
    .orderBy(desc(notifications.createdAt))
    .limit(100);

  const items = rows.map((n) => ({
    id: n.id, type: n.type, message: n.message, taskId: n.taskId, read: n.read, createdAt: n.createdAt.toISOString(),
  }));

  return (
    <>
      <PageHeader title="Notifications" description="Assignments, status changes and deadline reminders." />
      <NotificationList items={items} />
    </>
  );
}
