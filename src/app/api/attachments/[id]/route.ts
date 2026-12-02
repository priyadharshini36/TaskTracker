import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { taskAttachments } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/domain";
import { contentDisposition, isInlineSafe } from "@/lib/activity/attachments";
import { getStorage } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Auth-checked download. Add ?inline=1 to preview safe types (images, PDF, text). */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!can(user.role, "tasks:view")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const [a] = await db.select().from(taskAttachments).where(eq(taskAttachments.id, id)).limit(1);
  if (!a) return NextResponse.json({ error: "Not found" }, { status: 404 });

  let data: Buffer;
  try {
    data = await getStorage().get(a.storageKey);
  } catch {
    return NextResponse.json({ error: "File is missing from storage" }, { status: 410 });
  }
  const inline = req.nextUrl.searchParams.get("inline") === "1" && isInlineSafe(a.mime);
  return new NextResponse(new Uint8Array(data), {
    headers: {
      "Content-Type": a.mime,
      "Content-Length": String(data.length),
      "Content-Disposition": contentDisposition(a.fileName, inline),
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox; default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'",
      "Cache-Control": "private, no-store",
    },
  });
}
