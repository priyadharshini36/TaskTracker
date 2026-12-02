import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session-token";

/** Cheap gate: anything but /login and static assets needs a valid signed cookie. */
export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);

  // Cron endpoints authenticate themselves with CRON_SECRET (no session cookie).
  if (pathname.startsWith("/api/cron/")) return NextResponse.next();

  if (pathname === "/login") {
    // Signed-in redirect happens in the login page after a live DB check; redirecting
    // here would loop for a valid token whose user was deactivated or deleted.
    return NextResponse.next();
  }
  if (!session) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const url = new URL("/login", req.url);
    if (pathname !== "/") url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|ico|css|js)$).*)"],
};
