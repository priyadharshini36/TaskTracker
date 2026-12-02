import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { generateReminders } from "@/lib/notifications/reminders";

export const dynamic = "force-dynamic";

function authorised(req: NextRequest, secret: string): boolean {
  const header = req.headers.get("authorization");
  const given = header?.startsWith("Bearer ") ? header.slice(7) : req.headers.get("x-cron-secret") ?? "";
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function handle(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET is not configured" }, { status: 503 });
  if (!authorised(req, secret)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return NextResponse.json({ ok: true, ...(await generateReminders(db)) });
  } catch (err) {
    console.error("reminder run failed", err);
    return NextResponse.json({ error: "Reminder run failed" }, { status: 500 });
  }
}

export const GET = handle;
export const POST = handle;
