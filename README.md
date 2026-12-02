# Task Tracker

Next.js 15 (App Router) + TypeScript + Tailwind v4 + PostgreSQL (Drizzle) task tracking app.

## Setup

```bash
npm install
cp .env.example .env      # set DATABASE_URL and AUTH_SECRET (32+ chars)
npm run db:push           # create tables + task_no_seq (or: db:generate / db:migrate)
npm run db:seed           # demo users + sample tasks (add -- --reset to wipe and reseed)
npm run dev
```

Demo logins (password = `SEED_DEFAULT_PASSWORD`, default in `.env.example`):
`admin@example.com`, `manager@example.com`, `priya@example.com` (member), `viewer@example.com`.

## Scripts

`dev`, `build`, `start`, `typecheck`, `lint`, `test` (vitest), `db:generate`, `db:push`, `db:migrate`, `db:seed`, `db:setup`.

## Layout

- `src/db` - Drizzle schema (users, tasks, task_status_history, task_comments, task_attachments, notifications, audit_log) and client.
- `src/lib/domain.ts` - pure logic: enums, labels, `can()` permission matrix, `canModifyTask`, `isOverdue` (computed, never stored).
- `src/lib/auth.ts` - bcrypt + signed JWT cookie; `requireUser`, `requireRole` (pages), `requirePermission` (actions/routes, throws `ForbiddenError`).
- `src/lib/session-token.ts` + `src/middleware.ts` - edge-safe cookie verification and route gate.
- `src/lib/server-helpers.ts` - `nextTaskNo()` (TSK-0001 via Postgres sequence), `writeAudit`, `notify`.
- `src/lib/action-state.ts` - `ActionState` shape, zod error flattening, friendly failures for server actions.
- `src/components` - UI kit: `ui.tsx` (Button, Card, StatCard, badges, ProgressBar, EmptyState, PageHeader), `form.tsx`, `modal.tsx`, `toast.tsx`, `data-table.tsx`, `app-shell.tsx`.

## Roles

ADMIN: everything incl. users. MANAGER: create/assign/reassign/delete, all reports. MEMBER: own tasks, create for self. VIEWER: read-only.
Always enforce with `requirePermission()` / `canModifyTask()` server-side.

## Run, test, deploy

```bash
npm run dev          # http://localhost:3000
npm run typecheck && npm run lint && npm test
npm run build && npm start
npm run smoke        # HTTP smoke test (pages, 404, xlsx/pdf export, auth gates) against a running, seeded server
npm run reminders    # due/overdue reminder run (or call /api/cron/reminders with CRON_SECRET)
```

### Seed credentials (development only)

`npm run db:seed` creates `admin@example.com`, `manager@example.com`, `priya@example.com` (member) and `viewer@example.com`, all with the
password in `SEED_DEFAULT_PASSWORD` (falls back to `ChangeMe#2026` when unset). Never seed production, and change or remove these accounts
before any real deployment; set a strong `AUTH_SECRET` and `CRON_SECRET`.

### Security notes

- Every server action calls `requirePermission`/`requireUser` and re-checks task ownership via `canModifyTask`; API routes check the session and role. Input is validated with zod.
- Server actions are POST-only with Next's built-in Origin check (CSRF); the session cookie is HttpOnly/SameSite. Responses carry nosniff, frame-deny and referrer headers.
- Attachments download only through an authenticated route with sandboxed CSP.
- Error boundaries (`error.tsx`), `not-found.tsx` and `loading.tsx` cover app routes.
