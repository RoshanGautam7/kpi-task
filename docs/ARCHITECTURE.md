# WorkFlow CRM: Architecture

Status: design approved 2026-11-29. Phase 1 infrastructure exists; feature modules do not.

Related: [DATABASE](DATABASE.md), [BUSINESS_RULES](BUSINESS_RULES.md), [SECURITY](SECURITY.md), [IMPLEMENTATION_PLAN](IMPLEMENTATION_PLAN.md), [IMPLEMENTATION_STATUS](IMPLEMENTATION_STATUS.md). The source of requirements is [MASTER_SPECIFICATION](MASTER_SPECIFICATION.md).

The application name comes from configuration (`APP_NAME`, `VITE_APP_NAME`), never from literals.

## 1. System shape

A modular monolith on one Linux VPS.

```mermaid
flowchart LR
  B[Browser: React SPA] -->|HTTPS| N[Nginx]
  N -->|static files| S[(Vite build)]
  N -->|/api/v1 and /socket.io| A[Node process: Express + Socket.IO + scheduler]
  A -->|app role, RLS enforced| P[(PostgreSQL)]
  A -->|worker role| P
  A --> F[(Storage adapter: disk or S3)]
  A --> M[SMTP]
```

Frontend and API share one origin. This keeps cookies `SameSite=Strict` and CORS narrow.

## 2. Stack

| Concern | Choice | Note |
|---|---|---|
| Runtime | Node.js 24, ES modules, JavaScript | |
| HTTP | Express 5 | Confirm in Phase 1 |
| ORM | Prisma **7.x** (schema validated on 7.10.1) | npm `latest` pointed to `8.0.0-rc.36` on 2026-11-29. The spec excludes experimental packages, so pin 7.x |
| Database | PostgreSQL, current stable major | Docker for development and test |
| Validation | Zod on both sides | |
| Auth | Argon2id, JWT access token, opaque rotating refresh token | |
| Logging | Pino | Redaction configured centrally |
| Real time | Socket.IO | |
| UI | React, Vite, Tailwind, React Router, TanStack Query, React Hook Form, Lucide, Recharts | |
| Drag and drop | dnd-kit | |
| Calendar | FullCalendar, MIT-licensed month, week and day views only | Premium views are not used |
| Dates | date-fns and its timezone support | |
| Tests | Vitest, Supertest, React Testing Library, Playwright | |

Exact versions are pinned in the two `package.json` files and lockfiles: Express 5.3.0, Prisma 7.10.1, Zod 4.6.7, React 19.3.1, React Router 8.5.3, Vite 8.4.0, Vitest 5.1.2. UI primitives come from `radix-ui`. ESLint stays on 9.39.5 until the accessibility plugin supports 10.

The Prisma 7 JavaScript path (`prisma-client-js` with `@prisma/adapter-pg`) was proven on PostgreSQL 17.5 with no models. Client generation with the real schema is verified in Phase 2.

## 3. Key decisions

| # | Decision | Alternatives considered | Why |
|---|---|---|---|
| D1 | Modular monolith | Microservices; separate worker service | One deployable, shared transactions. Module boundaries keep later extraction possible |
| D2 | Feature modules, no `models/` folder | Spec's layer-first MVC | Prisma's schema already is the model layer. Wrapper model files would be empty pass-throughs. A feature folder keeps one change in one place |
| D3 | Layers: route, validator, controller, service, repository | Controllers calling Prisma directly | Services own transactions and policy; repositories always require a tenant context |
| D4 | Tenant in the URL: `/api/v1/workspaces/:workspaceId/...` | `X-Workspace-Id` header; workspace inside the JWT | Explicit in logs and caches, hard to forget, supports several tabs on different workspaces. Deviates from the spec's flat routes |
| D5 | Shared database, shared schema, composite foreign keys plus RLS | Schema per tenant; database per tenant; app scoping only | Cheap to operate and migrate. Two database-level defences behind the application checks |
| D6 | Super Admin is `users.is_platform_admin` | Tenant role; cross-tenant superuser | Operator manages accounts and workspaces without reading tenant content |
| D7 | Transactional outbox table | Emitting inline after commit; Redis queue | No lost or premature email, socket or notification events; no new infrastructure |
| D8 | In-process cron with PostgreSQL advisory locks and `job_runs` | BullMQ and Redis; system cron | Enough for one instance. BullMQ is added when queue depth, retries or a second instance require it |
| D9 | Storage adapter with local disk and S3 drivers | S3 only | Simple development; production uses S3-compatible storage |
| D10 | Optimistic concurrency with a `version` column | Last write wins; row locks held across requests | Prevents silent overwrites on boards and reviews |
| D11 | Decimal `position` for board ordering | Integer reindexing | A move updates one row; a background renumber runs if gaps collapse |
| D12 | Permissions loaded per request from the database | Embedding permissions in the JWT | Role changes and removals take effect immediately |
| D13 | Socket rooms per user only | Workspace and project rooms | The server decides recipients at send time, so removal cannot leave a stale subscription |

## 4. Backend structure

```
backend/
  src/
    config/         env.js, database.js, cors.js, logger.js, app.js
    middleware/     requestId, requestLogger, authenticate, csrf, workspaceContext,
                    authorize, validate, rateLimiter, upload, errorHandler, notFound
    lib/            errors, apiResponse, pagination, dates, tokens, password,
                    tenantDb (RLS transaction wrapper), outbox, storage/, mailer/
    modules/
      auth/  users/  workspaces/  invitations/  roles/  projects/
      project-members/  tasks/  comments/  attachments/  labels/
      personal-tasks/  performance/  notifications/  dashboard/
      reports/  activity/  audit/  platform/
    jobs/           scheduler, outboxDispatcher, reminders, recurrence,
                    expiry, cleanup, exports, jobRunner
    sockets/        index, auth
    routes.js       mounts module routers under /api/v1
    app.js
    server.js       startup and graceful shutdown
  prisma/           schema.prisma, migrations/, seed.js
  prisma.config.js
  tests/            unit/, integration/, authorization/, security/, helpers/
```

Each module holds `*.routes.js`, `*.controller.js`, `*.service.js`, `*.repository.js`, `*.validator.js` and, where access depends on the resource, `*.policy.js`. Modules call each other through services, never through another module's repository.

The repository root also has `scripts/` (shared tooling), `docker/` and `.github/workflows/`.

## 5. Frontend structure

```
frontend/
  src/
    app/            providers, router, guards, error boundary
    api/            axios client, refresh single-flight, query keys
    components/ui/  design-system primitives
    components/     layout, data-table, charts, common
    layouts/        AuthLayout, DashboardLayout
    features/       auth, workspace, members, roles, projects, tasks, board,
                    calendar, personal, team, performance, notifications,
                    workflow, dashboard, reports, admin, settings, system
                    (each: pages/, components/, api.js, hooks.js, schemas.js)
    hooks/  contexts/  lib/  constants/  styles/ (tokens)
    App.jsx  main.jsx
  e2e/
```

- Server state lives in TanStack Query. Query keys start with the workspace ID; switching workspace clears tenant caches.
- The access token is held in memory. A reload obtains a new one through the refresh cookie.
- UI permission checks use the `permissions` list returned by the workspace and project endpoints. They only hide controls; the API decides.
- Routes are code-split per feature. Light and dark themes use CSS variables; the choice is stored on the user and cached locally to avoid a flash.
- Visual direction: see [DESIGN](DESIGN.md). It is reviewed before feature screens are built.

## 6. API conventions

- Response envelopes follow spec section 16. Lists add `meta: { page, pageSize, total }`; activity and notification feeds use cursor pagination.
- Sort and filter fields are allow-listed per endpoint. `pageSize` is capped at 100.
- Updates to versioned resources send `version`; a mismatch returns `409 VERSION_CONFLICT`.
- Resources the caller cannot see return `404`. Visible resources with a disallowed action return `403`.

## 7. API module map

`W` means `/api/v1/workspaces/:workspaceId`. Lines marked `+` are additions to the spec.

| Module | Endpoints |
|---|---|
| Auth | `POST /auth/register, login, refresh, logout, logout-all, forgot-password, reset-password, verify-email`; `+ POST /auth/resend-verification`; `+ GET /auth/csrf` |
| Me | `GET, PATCH /users/me`; `PATCH /users/me/password`; `+ PUT /users/me/avatar`; `+ GET /users/me/sessions`; `+ DELETE /users/me/sessions/:sessionId`; `+ GET /users/me/login-history`; `+ POST /users/me/deactivate` |
| Workspaces | `POST, GET /workspaces`; `GET, PATCH W`; `+ DELETE W`; `+ PUT W/logo` |
| Members | `GET W/members`; `+ GET W/members/:memberId` (with projects, tasks, workload); `PATCH W/members/:memberId`; `+ PUT W/members/:memberId/roles`; `+ POST W/members/:memberId/removal-preview`; `+ DELETE W/members/:memberId` |
| Invitations | `POST W/invitations`; `+ GET W/invitations`; `+ DELETE W/invitations/:id`; `+ POST /invitations/lookup`; `+ POST /invitations/accept` |
| Roles | `GET, POST W/roles`; `PATCH, DELETE W/roles/:roleId`; `GET /permissions` |
| Projects | `POST, GET W/projects`; `GET, PATCH, DELETE W/projects/:projectId`; `POST .../archive, .../restore`; `+ PATCH .../status`; `+ GET .../activity` |
| Project members | `GET, POST .../members`; `PATCH, DELETE .../members/:memberId`; `+ POST .../members/:memberId/removal-preview` |
| Project workflow | `+ GET .../workflow`; `+ POST .../workflow/statuses`; `+ PATCH .../workflow/statuses/:statusId`; `+ POST .../workflow/statuses/:statusId/archive`; `+ PUT .../workflow/order`; `+ PUT .../workflow/transitions` (paths under `W/projects/:projectId`; the default status and limits are set on the status) |
| Tasks | `POST, GET W/projects/:projectId/tasks`; `+ GET W/tasks` (cross-project, mine, overdue, upcoming); `GET, PATCH, DELETE W/tasks/:taskId`; `PATCH .../status`; `+ PATCH .../position`; `+ GET .../history` |
| Assignments | `GET, POST W/tasks/:taskId/assignees`; `DELETE .../assignees/:memberId`; `+ PATCH .../assignees/:memberId` (own status, contribution weight) |
| Collaboration | `GET, POST W/tasks/:taskId/comments`; `PATCH, DELETE W/comments/:commentId`; `+ GET W/comments/:commentId/revisions`; `+` checklist, attachment, label and dependency routes |
| Personal | `POST, GET /personal-tasks`; `GET, PATCH, DELETE /personal-tasks/:id`; `+ POST .../complete, .../reopen`; `+ /personal-categories`; `+ /personal-recurrences` |
| Performance | `GET W/performance/me`; `GET W/performance/members/:memberId`; `GET, POST W/performance/reviews`; `GET, PATCH .../reviews/:id`; `POST .../reviews/:id/publish`; `+ .../reviews/:id/responses`; `+ GET .../reviews/:id/revisions`; `+ PUT W/tasks/:taskId/assignees/:memberId/rating`; `+ GET, POST W/performance/weights` |
| Notifications | `GET /notifications`; `PATCH /notifications/:id/read`; `POST /notifications/read-all`; `+ GET /notifications/unread-count`; `+ GET, PUT /notification-preferences` |
| Dashboard | `GET W/dashboard/workspace, personal`; `GET W/dashboard/projects/:projectId` |
| Reports | `+ GET W/reports/:type`; `+ POST, GET W/report-exports`; `+ GET W/report-exports/:id/download` |
| Audit | `+ GET W/audit-logs` |
| Platform | `+ GET /platform/users`; `+ PATCH /platform/users/:id/status`; `+ GET /platform/workspaces`; `+ GET, PATCH /platform/settings` |

Changes from the spec: workspace-owned routes are nested (D4); `/performance/users/:id` becomes `members/:memberId`; `GET /users`, `GET /users/:id` and `PATCH /users/:id/status` become member routes plus platform routes.

## 8. Events, jobs and real time

A service writes the business change, activity row and outbox row in one transaction. The dispatcher claims outbox rows with `FOR UPDATE SKIP LOCKED`, resolves recipients and their preferences, re-checks that each can still see the resource, inserts notifications with a `dedupe_key`, emits to the user's socket room and sends email. Failures retry with backoff, then become `DEAD` and are logged. Delivery is at least once; email can repeat after a crash between send and acknowledgement.

| Job | Schedule | Idempotency key |
|---|---|---|
| Outbox dispatch | every few seconds | outbox row |
| Due-soon and overdue notices | hourly, evaluated per timezone | task, user, kind, due date |
| Personal reminders | every minute | task and `reminder_at` |
| Recurring personal tasks | hourly | unique recurrence and occurrence date |
| Invitation expiry, token cleanup | daily | job name and date |
| Report exports | continuous | export row |

Performance metrics are calculated on request and frozen at publish, so no scheduled calculation is needed in v1.

## 9. Operations

Nginx terminates TLS, serves the build, proxies the API and WebSocket, sets security headers and request limits. systemd runs one Node process (preferred over PM2 here: no extra dependency). Health endpoints: `/healthz` and `/readyz`. Deploys run `prisma migrate deploy` with the migrator role as a separate gated step. The API, jobs and migrations use separate database roles ([DATABASE_SECURITY](DATABASE_SECURITY.md)).

## 10. Architectural risks

| Risk | Effect | Mitigation | When |
|---|---|---|---|
| Prisma 7 JavaScript client path. Its newer generator targets TypeScript; the schema uses `prisma-client-js`, which is deprecated | Setup rework, upgrade pressure | Spike in Phase 1 covering generator, driver adapter and config file. If it fails, bring alternatives to you before changing stack | Phase 1 |
| Triggers, RLS and partial indexes live outside the Prisma schema | Drift, or a later migration silently drops them | Hand-written SQL migrations, CI test that asserts every table's RLS and each trigger exists, review every generated migration | Phase 2 |
| RLS needs a transaction per unit of work | Pool exhaustion, latency | Short transactions, no network I/O inside, one wrapper, load check | Phase 2 |
| A query runs outside the wrapper | Empty results or errors | RLS fails closed; lint rule bans direct client imports outside `lib/` | Phase 2 |
| Single instance holds sockets, rate limits and scheduler | No horizontal scaling | Interfaces allow a Redis adapter later; run one instance until then | Documented |
| Scope: about 15 phases with full UI | Long delivery | Vertical slices, each usable and tested | All |
| Dashboard aggregation cost | Slow pages | Grouped SQL, indexes, `EXPLAIN` on seeded volume before any caching | Phase 13 |
| Git root is the shared parent `projects/` folder | Unrelated projects in history | `git init` inside `to-do-crm/` | Phase 1 |
