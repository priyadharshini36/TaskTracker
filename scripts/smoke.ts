/**
 * HTTP smoke test of the main flows against a running server (npm run dev / start) and a seeded DB.
 * Usage: npm run smoke   (BASE_URL defaults to http://localhost:3000)
 * Exits 0 with a SKIP message when the server or DB is not reachable.
 */
import "dotenv/config";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
let failures = 0;

function check(name: string, ok: boolean, extra = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? ` (${extra})` : ""}`);
  if (!ok) failures++;
}

class Jar {
  cookies = new Map<string, string>();
  async fetch(path: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    if (this.cookies.size) headers.set("cookie", [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; "));
    const res = await fetch(BASE + path, { ...init, headers, redirect: "manual" });
    for (const c of res.headers.getSetCookie()) {
      const [kv] = c.split(";");
      const i = kv.indexOf("=");
      this.cookies.set(kv.slice(0, i), kv.slice(i + 1));
    }
    return res;
  }
}

async function main() {
  let anon: Response;
  try { anon = await fetch(`${BASE}/`, { redirect: "manual" }); } catch { console.log(`SKIP  server not reachable at ${BASE}`); return; }
  check("anonymous / redirects to login", anon.status >= 300 && anon.status < 400 && (anon.headers.get("location") ?? "").includes("/login"));
  const api = await fetch(`${BASE}/api/reports/export?format=xlsx`);
  check("anonymous export is 401", api.status === 401);

  // Server actions need Next action ids, so mint a session cookie the same way the app does
  // and exercise pages and the export route over HTTP.
  const { Client } = await import("pg");
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  try { await db.connect(); } catch { console.log("SKIP  database not reachable"); return; }
  try {
    const { rows } = await db.query("select id,email,name,role from users where email=$1 and active", ["admin@example.com"]);
    if (!rows[0]) { console.log("SKIP  seed data missing (run npm run db:setup)"); return; }
    const { SESSION_COOKIE, signSession } = await import("../src/lib/session-token");
    const token = await signSession({ id: rows[0].id, name: rows[0].name, email: rows[0].email, role: rows[0].role });
    const jar = new Jar();
    jar.cookies.set(SESSION_COOKIE, token);
    for (const p of ["/", "/tasks", "/board", "/calendar", "/reports", "/team", "/notifications"]) {
      const r = await jar.fetch(p);
      check(`GET ${p} renders`, r.status === 200, String(r.status));
    }
    const nf = await jar.fetch("/tasks/99999999");
    check("unknown task is 404", nf.status === 404, String(nf.status));
    for (const f of ["xlsx", "pdf"]) {
      const r = await jar.fetch(`/api/reports/export?format=${f}&type=daily`);
      const buf = Buffer.from(await r.arrayBuffer());
      check(`export ${f}`, r.status === 200 && buf.length > 500, `${r.status}, ${buf.length} bytes`);
    }
    const bad = await jar.fetch("/api/reports/export?format=csv");
    check("export rejects bad format", bad.status === 400);
    const cron = await fetch(`${BASE}/api/cron/reminders`);
    check("cron without secret is rejected", cron.status === 401 || cron.status === 503);
  } finally {
    await db.end();
  }
}

main().then(() => { if (failures) { console.error(`${failures} check(s) failed`); process.exit(1); } }).catch((e) => { console.error(e); process.exit(1); });
