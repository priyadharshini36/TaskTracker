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
