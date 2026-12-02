import {
  pgTable, pgEnum, pgSequence, serial, integer, text, boolean, timestamp, date, index, uniqueIndex, jsonb,
} from "drizzle-orm/pg-core";

export const roleEnum = pgEnum("role", ["ADMIN", "MANAGER", "MEMBER", "VIEWER"]);
export const priorityEnum = pgEnum("task_priority", ["LOW", "MEDIUM", "HIGH", "CRITICAL"]);
export const statusEnum = pgEnum("task_status", [
  "NOT_STARTED", "IN_PROGRESS", "ON_HOLD", "PENDING_REVIEW", "COMPLETED", "CANCELLED",
]);

/** Source of the human-readable TSK-0001 numbers. */
export const taskNoSeq = pgSequence("task_no_seq", { startWith: 1, increment: 1 });

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: roleEnum("role").notNull().default("MEMBER"),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const tasks = pgTable(
  "tasks",
  {
    id: serial("id").primaryKey(),
    taskNo: text("task_no").notNull().unique(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    priority: priorityEnum("priority").notNull().default("MEDIUM"),
    status: statusEnum("status").notNull().default("NOT_STARTED"),
    percentComplete: integer("percent_complete").notNull().default(0),
    startDate: date("start_date"),
    dueDate: date("due_date"),
    assignedBy: integer("assigned_by").references(() => users.id),
    assignedTo: integer("assigned_to").references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (t) => [
    index("tasks_status_idx").on(t.status),
    index("tasks_assigned_to_idx").on(t.assignedTo),
    index("tasks_due_date_idx").on(t.dueDate),
  ],
);

export const taskStatusHistory = pgTable(
  "task_status_history",
  {
    id: serial("id").primaryKey(),
    taskId: integer("task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
    fromStatus: statusEnum("from_status"),
    toStatus: statusEnum("to_status").notNull(),
    changedBy: integer("changed_by").references(() => users.id),
    note: text("note"),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("history_task_idx").on(t.taskId)],
);

export const taskComments = pgTable(
  "task_comments",
  {
    id: serial("id").primaryKey(),
    taskId: integer("task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
    authorId: integer("author_id").references(() => users.id),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("comments_task_idx").on(t.taskId)],
);

export const taskAttachments = pgTable(
  "task_attachments",
  {
    id: serial("id").primaryKey(),
    taskId: integer("task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
    fileName: text("file_name").notNull(),
    size: integer("size").notNull(),
    mime: text("mime").notNull(),
    storageKey: text("storage_key").notNull(),
    uploader: integer("uploader").references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("attachments_task_idx").on(t.taskId)],
);

export const notifications = pgTable(
  "notifications",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    taskId: integer("task_id").references(() => tasks.id, { onDelete: "cascade" }),
    message: text("message").notNull(),
    read: boolean("read").notNull().default(false),
    /** Set for generated reminders so reruns never duplicate them. */
    dedupeKey: text("dedupe_key"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("notifications_user_idx").on(t.userId, t.read),
    uniqueIndex("notifications_dedupe_key_idx").on(t.dedupeKey),
  ],
);

export const auditLog = pgTable("audit_log", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
  action: text("action").notNull(),
  entity: text("entity").notNull(),
  entityId: text("entity_id"),
  detail: jsonb("detail"),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
});
