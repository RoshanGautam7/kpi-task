# WorkFlow CRM: Implementation Plan

Status: proposed. Phase 1 starts only after approval.

Rules and API paths are defined in [BUSINESS_RULES](BUSINESS_RULES.md), [SECURITY](SECURITY.md) and [ARCHITECTURE](ARCHITECTURE.md). Endpoints below are abbreviated.

## Working rules for every phase

1. State what will be built and list the files before changing them.
2. Build the slice end to end: service, API, authorisation, UI with loading, empty and error states.
3. Run migrations, lint and tests; fix failures; check the UI against the real API on desktop and mobile widths.
4. Update documentation and [IMPLEMENTATION_STATUS](IMPLEMENTATION_STATUS.md) with commands run and results.
5. Do not start the next phase with critical errors open. Ask before destructive database operations or major architecture changes.

## Dependencies

```mermaid
flowchart LR
  P1-->P2-->P3-->P4-->P5-->P6-->P7-->P8
  P3-->P9
  P8-->P10-->P11
  P10-->P12
  P9-->P12
  P11-->P13
  P12-->P13-->P14-->P15
```

## Changes from the spec's phase order

The 15 phases stay. RBAC enforcement moves into Phase 4 because workspace endpoints need it; Phase 5 becomes role management. Outbox, email and audit start in Phase 3. Security tests run in every phase. Attachments are in Phase 10, Kanban in 8, reports and exports in 13, calendar in 14. Member removal with reassignment is completed in Phase 8, once tasks exist.

## Phases

### 1. Project initialisation
- **Tables:** none.
- **Build:** `git init` in `to-do-crm/`; backend and frontend skeletons; PostgreSQL in Docker; environment validation; logging, error envelope, health checks; Prisma 7 JavaScript spike; design tokens, layouts and core UI components; lint, test runners, CI; README and DEVELOPMENT.
- **Endpoints:** `/healthz`, `/readyz`.
- **Exit:** both apps run, CI passes, bad environment fails fast, versions pinned, design direction approved.

### 2. Database and isolation
- **Tables:** all tables in [DATABASE](DATABASE.md).
- **Build:** role bootstrap; schema changes P1 to P5; migrations with constraints, indexes, triggers, grants and forced RLS; context wrapper and startup role check; permissions and system roles seed; expected-object manifest; test helpers for two tenants. Design: [DATABASE_SECURITY](DATABASE_SECURITY.md).
- **Exit:** every check in DATABASE_SECURITY section 9 passes as the restricted test role; migrations apply to an empty database and rerun cleanly. Drift comparison is an extra signal only.

### 3. Authentication and sessions
- **Tables:** `users`, `user_sessions`, `refresh_tokens`, `password_reset_tokens`, `email_verification_tokens`, `login_events`, `outbox_events`, `job_runs`, `audit_logs`.
- **Endpoints:** auth, me, sessions, login history, platform user status.
- **UI:** login, register, forgot, reset, verify, profile, sessions.
- **Exit:** T4 to T9 and T17 pass; AUTHENTICATION written. Avatar upload waits for the storage adapter, built here with a local driver.

### 4. Workspaces, members, invitations, RBAC core
- **Tables:** `workspaces`, `workspace_members`, `workspace_invitations`, `roles`, `permissions`, `role_permissions`, `workspace_member_roles`, `performance_weight_configs` (default row).
- **Endpoints:** workspaces, members, invitations.
- **UI:** selector, creation, settings, members, invitations.
- **Exit:** permission service unit-tested against the whole matrix; invitation flow end to end; T1, T3 pass; last-owner protection.

### 5. Role management
- **Tables:** existing RBAC tables.
- **Endpoints:** roles, permissions, audit log read.
- **UI:** roles, permissions, audit log.
- **Exit:** custom role cannot exceed its creator; system roles immutable; AUTHORIZATION written.

### 6. Projects
- **Tables:** `projects`, `project_members` (creator row), `activity_logs`, default `workflow_statuses` and `workflow_transitions` created with each project.
- **Endpoints:** project CRUD, status, archive, restore, search and filters.
- **UI:** list, create, edit, overview.
- **Exit:** PR rules and T2 pass.

### 7. Project members
- **Tables:** `project_members`.
- **Endpoints:** list, add, change role, remove (no assignments exist yet).
- **UI:** members tab.
- **Exit:** PM-1 to PM-3 and PM-7 pass; cross-workspace add rejected.

### 8. Tasks, assignments, Kanban, workflow configuration
- **Tables:** `workflow_statuses`, `workflow_transitions`, `tasks`, `task_assignees`, `task_status_history`, `task_due_date_history`, `task_labels`, `task_label_assignments`.
- **Endpoints:** tasks, status, position, assignees, labels, history, removal preview and resolution for project and workspace members, project workflow.
- **UI:** task list, detail drawer, forms, assignment, board with optimistic update and rollback, Workflow tab.
- **Order:** workflow configuration and its enforcement come before the board.
- **Exit:** TK, PM and WF rules and T20 pass; atomic multi-assign; T10 concurrency test.

### 9. Personal tasks
- **Tables:** `personal_tasks`, `personal_task_categories`, `personal_task_recurrences`.
- **Endpoints:** personal tasks, categories, recurrences.
- **UI:** today, upcoming, overdue, completed, list, categories. Calendar view arrives in Phase 14.
- **Exit:** PT rules, recurrence idempotency, T15.

### 10. Comments, checklists, attachments, timeline
- **Tables:** `task_comments`, `task_comment_revisions`, `comment_mentions`, `task_checklists`, `task_attachments`, `task_dependencies` (no UI yet).
- **Endpoints:** comments, checklist, attachments, activity.
- **UI:** comments with mentions, checklist, files, history, project activity.
- **Exit:** CM rules, T11, T12; S3 driver tested against a local S3-compatible server.

### 11. Performance
- **Tables:** `performance_weight_configs`, `performance_reviews`, `performance_review_items`, `performance_review_responses`, `performance_review_revisions`, `task_quality_ratings`.
- **Endpoints:** ratings, weights, metrics, reviews, publish, responses, revisions.
- **UI:** my and team performance, evaluation form, history, detail.
- **Exit:** methodology unit tests including the worked example, shared tasks and moved deadlines; T14.

### 12. Notifications
- **Tables:** `notifications`, `notification_preferences`.
- **Build:** consumes events emitted since Phase 3; Socket.IO; reminders and overdue jobs; email templates.
- **UI:** bell, centre, filters, preferences.
- **Exit:** NT rules, no duplicates on job rerun, T13.

### 13. Dashboards, reports, exports
- **Tables:** `report_exports`.
- **Endpoints:** dashboards, reports, exports.
- **UI:** workspace, personal and project dashboards; reports.
- **Exit:** query plans reviewed on seeded volume; no N+1; T16, T18.

### 14. Calendar, team and polish
- **Tables:** platform settings table if application settings need storage (schema change to be proposed).
- **UI:** project and personal calendar (month, week, day), team directory and member pages, platform admin pages, accessibility, responsive and theme audit, code splitting.
- **Exit:** keyboard and screen-reader pass; date-only values stable across timezones.

### 15. Hardening and deployment
- **Build:** full Playwright journey (spec section 24, steps 1 to 14); security review; load check; Nginx, systemd, backups, restore drill, deploy pipeline; remaining documentation (API, DEPLOYMENT, TESTING, CHANGELOG).
- **Exit:** all suites pass on a staging server; restore verified; no critical or high findings open.

## Later

MFA, Gantt and dependency UI, moving tasks between projects, billing, Redis and BullMQ, multiple instances.

## Test matrix from the spec

| Spec area | Phase |
|---|---|
| Permission service | 4 |
| Authentication utilities, registration, login, rotation | 3 |
| Workspace creation | 4 |
| Project service, creation, membership | 6, 7 |
| Task creation, assignment, multi-assignment | 8 |
| Personal tasks | 9 |
| Performance calculations and reviews | 11 |
| Invalid uploads | 10 |
| End-to-end journey | grows per phase, completed in 15 |
