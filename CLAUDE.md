# CLAUDE.md

Instructions for Claude Code sessions in `to-do-crm/`. Follow them for all work here.

## Project

**WorkFlow CRM** (working name, must stay configurable: `APP_NAME`, `VITE_APP_NAME`) is a multi-tenant SaaS for project, task, personal to-do and performance management.

**State:** Phase 1 (infrastructure) and Phase 2 (database, roles, RLS) are implemented and verified locally; neither is complete (CI and visual approval pending). Phase 3 (accounts and sessions, see [docs/AUTHENTICATION.md](docs/AUTHENTICATION.md)) was approved on 2026-11-30 and is in progress. Phase 4 is not approved. No workspace, project or task features exist. Check [docs/IMPLEMENTATION_STATUS.md](docs/IMPLEMENTATION_STATUS.md) for the current state before doing anything; it overrides this paragraph. Update this file when the state, commands or structure change.

## Documentation

Read the relevant document before changing the area it covers.

| File | Read before |
|---|---|
| [docs/MASTER_SPECIFICATION.md](docs/MASTER_SPECIFICATION.md) | Any feature (the requirements). Edit only at the user's explicit request, and mark the amendment |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Modules, API routes, jobs, sockets, dependencies |
| [docs/DATABASE.md](docs/DATABASE.md) | Schema, migrations, queries, RLS |
| [docs/DATABASE_SECURITY.md](docs/DATABASE_SECURITY.md) | Database roles, RLS, triggers, raw SQL, database tests |
| [docs/BUSINESS_RULES.md](docs/BUSINESS_RULES.md) | Behaviour, state changes, scoring |
| [docs/SECURITY.md](docs/SECURITY.md) | Auth, permissions, files, any endpoint |
| [docs/DESIGN.md](docs/DESIGN.md) | Any UI: tokens, layout, components |
| [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) | Starting or finishing a phase |
| [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) | Setup, environment variables, troubleshooting |

Where the design documents deliberately differ from the specification (listed in BUSINESS_RULES section 1, DATABASE section 3 and ARCHITECTURE section 7), follow the design documents. Report any other conflict instead of choosing silently. Items in BUSINESS_RULES section 11 are open: their defaults are not confirmed decisions.

## Stack

- **Backend:** Node.js, Express, **JavaScript ES modules (no TypeScript)**, PostgreSQL, Prisma 7.x, Zod, Argon2id, JWT access tokens with rotating refresh tokens, Socket.IO, Pino.
- **Frontend:** React, Vite, Tailwind, React Router, TanStack Query, React Hook Form, Zod, Lucide, Recharts, dnd-kit, FullCalendar (MIT views only), date-fns.
- **Tests:** Vitest, Supertest, React Testing Library, Playwright.
- **Production:** one Linux VPS, Nginx, systemd, S3-compatible storage, GitHub Actions. Redis and BullMQ only when a real need appears.

Use stable releases only. Do not take Prisma 8 pre-releases, even where npm tags one `latest`. Do not add infrastructure or major dependencies without approval.

## Structure

```
backend/src/{config,middleware,lib,modules/<feature>,jobs,sockets}
backend/{prisma,tests/{unit,integration,authorization,security,helpers}}
frontend/src/{app,api,components,layouts,features/<feature>,hooks,contexts,lib,constants,styles}
frontend/e2e
scripts/            shared tooling
docs/
```

No `models/` folder. Details: ARCHITECTURE sections 4 and 5.

## Architecture conventions

- Modular monolith. Request path: route → validator → controller → service → repository.
- Controllers are thin. Services own business rules, transactions and policy calls. Only repositories query the database.
- A module reaches another module through its service, never its repository.
- Workspace-owned routes live under `/api/v1/workspaces/:workspaceId/`. Auth, own profile, personal tasks and notifications are global.
- Success: `{ success, message, data }`. Error: `{ success: false, message, code, errors }`. Lists are paginated (maximum 100) with allow-listed sort and filter fields.
- Side effects (email, notifications, socket events) go through the outbox table, written in the same transaction as the change.
- Jobs must be idempotent.

## Database rules

- UUID keys; `timestamptz` in UTC; calendar dates as `date`; `snake_case` names via `@map`.
- Every tenant table has `workspace_id`, composite foreign keys and an RLS policy (`role_permissions` is scoped through `roles`). Personal and notification tables are scoped by `user_id`.
- All tenant queries run in the tenant transaction wrapper that sets `app.workspace_id` and `app.user_id`. No direct Prisma client imports outside `lib/`. No network calls inside a transaction.
- The app database role never owns tables or bypasses RLS. RLS is enabled and forced as listed in DATABASE_SECURITY; tenant keys and status categories are immutable.
- Use transactions for multi-row changes; follow the lock order in DATABASE section 7.
- Do not hard-delete or cascade-delete business history. Never update or delete append-only tables.
- Change the schema only through migrations. Never `db push` against shared data. Review generated SQL so triggers, RLS, checks and partial indexes are not dropped.
- Once `backend/prisma/schema.prisma` exists it is the source of truth; keep DATABASE.md in step.
- **Ask first** before destructive database operations (reset, drop, truncate, data-losing migration).

## Security requirements

- Authenticate and authorise every non-public endpoint. Authorise against the actual resource and its project.
- Never trust user, workspace or resource IDs from the client. Verify membership, and look up IDs in request bodies within the same workspace and project.
- Check permissions through the permission service, never by role name. UI hiding is not authorisation.
- Hidden resource → `404`; visible resource, forbidden action → `403`.
- Validate body, query and params with Zod and reject unknown fields. No `$queryRawUnsafe`.
- Argon2id for passwords. Store only hashes of refresh, reset, verification and invitation tokens. Access token in frontend memory only.
- Refresh cookie: HttpOnly, Secure, SameSite=Strict, auth path; CSRF token and Origin check on cookie routes.
- Return allow-listed fields. Never log secrets or request bodies; never return stack traces or database errors.
- No hardcoded secrets or default production passwords. Never commit `.env`; keep `.env.example` current and validate the environment at startup.
- Never weaken a security control to make development or a test pass.

## Important business rules

- Only **active members of that project** (with an active workspace membership and account) can be assigned its tasks, including for Owners and Admins. Enforced in the service and by database trigger.
- Multi-assignment is all-or-nothing.
- Projects are private to their members, plus workspace Owner and Admin.
- Super Admin is a platform flag with no access to tenant content. Each workspace keeps at least one Owner.
- An active project keeps at least one Manager.
- Removing a member requires every open assignment to be reassigned or unassigned in the same transaction. History is kept.
- Assignees finishing never completes a task; a project setting may move it to In Review.
- Task statuses are configured per project (BUSINESS_RULES section 5A). Status changes follow that project's transitions, permissions and limits, and write history. Rules key on the status category, never the status name.
- Personal tasks are visible only to their owner. No administrative path.
- Overdue is judged by calendar date in the workspace timezone (user timezone for personal tasks).
- Performance: no self-review; drafts hidden from the reviewee; publishing freezes a snapshot and methodology version; scores are never presented as a measure of a person's worth.

## Coding standards

- `async`/`await`; no unhandled promises or silent catches. Throw typed errors handled centrally.
- Names: backend files `feature.layer.js`; React components `PascalCase.jsx`; functions and variables `camelCase`; error codes `UPPER_SNAKE_CASE`.
- Small, reused modules; no speculative abstraction. Comments explain why.
- Avoid N+1 queries; aggregate in the database.
- UI: reusable design-system components; premium, mobile-first, accessible, light and dark themes, restrained motion; loading, empty and error states. It must not look like a bare Tailwind or generic dashboard template.
- No mock data, fake API calls, dead buttons or placeholder implementations in production code.

## Commands

Run from `to-do-crm/`. Each was run successfully on 2026-11-29 unless marked.

| Command | Purpose |
|---|---|
| `npm run setup` | Install both apps from lockfiles, generate Prisma client |
| `npm run db:up`, `npm run db:down` | PostgreSQL 18 container on port 5433 |
| `npm run dev:backend`, `npm run dev:frontend` | Dev servers (4000, 5173) |
| `npm run db:setup`, `npm run db:migrate` | Roles and migrations; apply migrations |
| `npm run lint`, `npm run format:check` | ESLint, Prettier |
| `npm test` | Unit, integration, security and component tests |
| `npm run test:db` | PostgreSQL isolation, integrity, race and catalogue tests |
| `npm run test:e2e` | Playwright, desktop and mobile; needs the database |
| `npm run build`, `npm run audit` | Production build, vulnerability report |

Account endpoints are tested in `backend/tests/database/auth/` (run by `test:db`). Workspace authorisation tests do not exist yet. When the database design changes, update `backend/tests/database/helpers/expected.js` and review the catalogue snapshot.

Local environment: Windows; `psql` is not on PATH. Run tests through the npm scripts (they correct a drive-letter casing problem). Do not modify the installed PostgreSQL service or its data.

## Workflow

1. Work one phase at a time, only after the user approves it. Approval of one phase does not cover the next.
2. Before coding, explain what will be built and list files to create or change. In plans, lead with tables, then endpoints, then UI.
3. Build a complete slice: schema, service, API, authorisation, validation, UI, tests, docs.
4. Run migrations, lint and tests; fix root causes. Never skip or disable a failing test.
5. Verify frontend and backend integration, including mobile width.
6. Update docs and IMPLEMENTATION_STATUS with the commands run and their real results.
7. Do not advance with critical errors open. State plainly anything unverified.
8. Ask before major architecture changes, destructive actions, or deleting existing files.
9. Git: the enclosing repository is the shared `projects/` folder. `to-do-crm/` has its own repository (branch `main`); never stage or commit it from the parent. Commit or push only when asked. No commits exist yet.

**Done** means: schema and migration, service and endpoint, authentication, authorisation, validation, error handling, integrated UI with its states, passing tests (including cross-tenant access), and updated documentation.

## Phase Management Rules

1. Always read [docs/IMPLEMENTATION_ROADMAP.md](docs/IMPLEMENTATION_ROADMAP.md) before starting a phase.
2. Work on only one phase at a time.
3. Never automatically start the next phase.
4. Always create an implementation plan before writing code.
5. Wait for the user's explicit approval before implementing a phase.
6. Update the roadmap status only after completing verification.
7. Never mark a phase `COMPLETE` if required tests or checks fail.
8. Preserve completed work when moving to the next phase.
9. Never skip a phase without the user's approval.
10. At the end of each phase, report completed tasks, tests, remaining issues, and the next phase name.
