/** Generates due-soon / overdue notifications once (safe to run repeatedly): npm run reminders */
import "dotenv/config";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "../src/db/schema";
import { generateReminders } from "../src/lib/notifications/reminders";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/tasktracker",
});

generateReminders(drizzle(pool, { schema }))
  .then((r) => console.log(`Reminders: ${r.created} created, ${r.skipped} already sent, ${r.emailed} emailed`))
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => pool.end());
