# WorkFlow CRM: Database

Status: implemented in Phase 2. [`backend/prisma/schema.prisma`](../backend/prisma/schema.prisma) is the source of truth. Roles, Row-Level Security, triggers, constraints and verification are in [DATABASE_SECURITY](DATABASE_SECURITY.md); the SQL that runs is in `backend/prisma/migrations`.

Related: [ARCHITECTURE](ARCHITECTURE.md), [BUSINESS_RULES](BUSINESS_RULES.md), [SECURITY](SECURITY.md).

## 1. Conventions

- UUID primary keys, `snake_case` table and column names, `timestamptz(3)` in UTC.
- Calendar dates (project, task and personal due dates, review periods) are `date`.
- Every tenant-owned table has `workspace_id`. The one exception is `role_permissions`, which inherits it from `roles`.
- Soft delete (`deleted_at`) or status columns wherever history matters. History foreign keys use `Restrict` or `NoAction`.
- Actors inside a workspace reference `workspace_members`, not `users`, so the database proves the actor belongs to the tenant.

## 2. ER diagrams

Only keys and defining columns are shown. Actor references (created by, assigned by and similar) all point to `workspace_members` and are omitted for legibility.

### Identity, workspaces, RBAC

```mermaid
erDiagram
  users ||--o{ user_sessions : has
  user_sessions ||--o{ refresh_tokens : rotates
  users ||--o{ password_reset_tokens : requests
  users ||--o{ email_verification_tokens : verifies
  users |o--o{ login_events : records
  users ||--o{ workspace_members : joins
  workspaces ||--o{ workspace_members : contains
  workspaces ||--o{ workspace_invitations : issues
  workspaces |o--o{ roles : "custom roles"
  roles ||--o{ role_permissions : grants
  permissions ||--o{ role_permissions : in
  workspace_members ||--o{ workspace_member_roles : holds
  roles ||--o{ workspace_member_roles : assigned
  roles ||--o{ workspace_invitations : offers
```

### Projects and tasks

```mermaid
erDiagram
  workspaces ||--o{ projects : owns
  projects ||--o{ project_members : has
  workspace_members ||--o{ project_members : participates
  roles ||--o{ project_members : "project role"
  projects ||--o{ tasks : contains
  projects ||--o{ workflow_statuses : configures
  workflow_statuses ||--o{ workflow_transitions : "from / to"
  workflow_statuses ||--o{ tasks : "current status"
  tasks ||--o{ task_assignees : has
  project_members ||--o{ task_assignees : "assigned via"
  tasks ||--o{ task_checklists : has
  tasks ||--o{ task_comments : has
  task_comments ||--o{ task_comment_revisions : revised
  task_comments ||--o{ comment_mentions : mentions
  project_members ||--o{ comment_mentions : mentioned
  tasks ||--o{ task_attachments : has
  projects ||--o{ task_labels : defines
  tasks ||--o{ task_label_assignments : tagged
  task_labels ||--o{ task_label_assignments : used
  tasks ||--o{ task_dependencies : "depends / blocks"
  tasks ||--o{ task_status_history : logs
  tasks ||--o{ task_due_date_history : logs
  task_assignees ||--o{ task_quality_ratings : rated
```

### Personal, performance, communication, operations

```mermaid
erDiagram
  users ||--o{ personal_tasks : owns
  users ||--o{ personal_task_categories : owns
  users ||--o{ personal_task_recurrences : owns
  personal_task_categories |o--o{ personal_tasks : groups
  personal_task_recurrences |o--o{ personal_tasks : generates
  workspaces ||--o{ performance_weight_configs : versions
  performance_weight_configs ||--o{ performance_reviews : applied
  workspace_members ||--o{ performance_reviews : "reviewee / evaluator"
  projects |o--o{ performance_reviews : scopes
  performance_reviews ||--o{ performance_review_items : scores
  performance_reviews ||--o{ performance_review_responses : answered
  performance_reviews ||--o{ performance_review_revisions : revised
  users ||--o{ notifications : receives
  users ||--o{ notification_preferences : sets
  workspaces ||--o{ activity_logs : timeline
  workspaces ||--o{ report_exports : exports
  audit_logs
  outbox_events
  job_runs
```

## 3. Tables and relationships

"WS" in the isolation column means RLS on `workspace_id`.

| Table | Purpose and relationships | Deletion | Isolation |
|---|---|---|---|
| `users` | Global account. Unique lowercase email | Deactivate or anonymise | App layer |
| `user_sessions` | One per login; the refresh-token family | Revoke, later purge | App layer |
| `refresh_tokens` | Hashed tokens, chained by `replaced_by_id` | Purge with session | App layer |
| `password_reset_tokens`, `email_verification_tokens` | Hashed, single use | Purge after expiry | App layer |
| `login_events` | Login history; email stored hashed | Retention purge | App layer |
| `workspaces` | Tenant root | Soft | Current workspace, or own memberships |
| `workspace_members` | User in workspace, unique pair | Status `REMOVED` | WS, or own rows |
| `workspace_invitations` | Email, role, hashed token | Accepted, revoked or expired | WS |
| `roles` | System (null workspace) or custom; scope `WORKSPACE` or `PROJECT` | Custom only, if unused | WS plus system rows |
| `permissions` | Global catalogue, seeded | Never | Read only |
| `role_permissions` | Role to permission | With role | Through role |
| `workspace_member_roles` | Member's workspace roles | Hard (audited) | WS |
| `projects` | Belongs to workspace | Soft; archive column | WS |
| `project_members` | Workspace member in project with one project role. Unique pair; composite FKs force a single workspace | Status `REMOVED`, reactivated on re-add | WS |
| `tasks` | Belongs to project in the same workspace | Soft | WS |
| `workflow_statuses` | Per-project statuses with a fixed category | `archived_at`, never deleted | WS |
| `workflow_transitions` | Allowed from and to pairs, with a managers-only flag | Hard (audited) | WS |
| `task_assignees` | Task to project member; both FKs share `project_id` | `removed_at` | WS |
| `task_checklists` | One row per checklist item | Hard (audited) | WS |
| `task_comments` | Author is a workspace member | Soft | WS |
| `task_comment_revisions` | Previous bodies | Never | WS |
| `comment_mentions` | Mentioned project members | With comment | WS |
| `task_attachments` | File metadata; bytes in storage | Soft, bytes purged later | WS |
| `task_labels`, `task_label_assignments` | Per-project labels | Hard | WS |
| `task_dependencies` | Same project only; used in a later phase | Hard | WS |
| `task_status_history`, `task_due_date_history` | Typed history used by performance | Append-only | WS |
| `task_quality_ratings` | Manager rating per assignment | Superseded | WS |
| `personal_tasks`, `personal_task_categories`, `personal_task_recurrences` | User-owned, no workspace | Soft for tasks | RLS on `user_id` |
| `performance_weight_configs` | Immutable versions | Never | WS |
| `performance_reviews` | Reviewee, evaluator, optional project, period | Drafts soft; published never | WS |
| `performance_review_items`, `_responses`, `_revisions` | Criteria, replies, edit snapshots | With draft only | WS |
| `notifications` | Per user, optional workspace, deduplicated | Retention purge | RLS on `user_id` |
| `notification_preferences` | Per user and type | Hard | RLS on `user_id` |
| `activity_logs` | Product timeline | Append-only | WS |
| `audit_logs` | Security trail, no foreign keys | Append-only, retention by owner role | WS for reads |
| `outbox_events`, `job_runs` | Delivery and job bookkeeping | Purge | Worker role; app may insert outbox |
| `report_exports` | Async exports | Expire | WS |

### Differences from the specification

| Change | Reason |
|---|---|
| `refresh_tokens` **and** `user_sessions` | A session is the family needed for reuse detection |
| `task_activity_history` removed | `activity_logs.task_id` covers it without duplicate writes |
| Added: `task_comment_revisions`, `comment_mentions`, `task_quality_ratings`, `task_due_date_history`, `performance_review_revisions`, `personal_task_recurrences`, `login_events`, `outbox_events`, `job_runs`, `report_exports` | Required by features the spec describes |
| No `project_manager` column | Derived from `project_members.role_id` |
| No `ARCHIVED` status | `projects.archived_at` preserves the prior status |
| Task status is a row in `workflow_statuses`, not an enum | Configurable workflows; tasks keep a copy of the category for rules and constraints |
| `notifications.read_at` replaces `is_read` | Same index purpose, more information |

## 4. How cross-tenant and cross-project links are blocked

```
workspace_members  unique (workspace_id, id)
projects           unique (workspace_id, id)
project_members    unique (workspace_id, project_id, id)
  FK (workspace_id, project_id)          -> projects
  FK (workspace_id, workspace_member_id) -> workspace_members
tasks              unique (workspace_id, project_id, id)
  FK (workspace_id, project_id)          -> projects
task_assignees
  FK (workspace_id, project_id, task_id)           -> tasks
  FK (workspace_id, project_id, project_member_id) -> project_members
```

A row linking a task in project A to a member of project B has no valid `project_id` value, so PostgreSQL rejects it. Comments, labels, dependencies, attachments, ratings and reviews follow the same pattern.

Foreign keys cannot express "**active** member". Section 6 adds triggers for that.

## 5. Indexes

All indexes in spec section 15 are covered:

| Spec index | Provided by |
|---|---|
| `projects(workspace_id, status)` | same |
| `project_members(project_id, workspace_member_id)` | unique constraint |
| `tasks(project_id, status)` | `(project_id, status_id, position)` |
| `tasks(due_date)` | same, plus `(workspace_id, due_date)` |
| `task_assignees(project_member_id)` | same |
| `personal_tasks(user_id, status)` | same |
| `notifications(user_id, is_read, created_at)` | `(user_id, read_at, created_at)` |
| `activity_logs(workspace_id, created_at)` | same |

Text search starts with `pg_trgm` GIN indexes on `projects.name`, `tasks.title` and `personal_tasks.title`.

## 6. Database security and custom SQL

Defined in [DATABASE_SECURITY](DATABASE_SECURITY.md):

| Topic | Section |
|---|---|
| Roles, bootstrap, grants, connections | 1 |
| Transaction context | 2 |
| Row-Level Security for all 45 tables (37 protected, 8 global) | 3 |
| Seeding, migrations, backfills | 4 |
| Triggers, including `updated_at` | 5 |
| Immutable columns | 6 |
| Constraints, indexes, rule PT-6 | 7 |
| Prisma schema changes and raw SQL rules | 8 |
| Verification plan | 9 |

Foreign keys cannot express "**active** member", state transitions or tenant-matching roles; triggers do. "An `ACTIVE` project keeps a manager" is enforced in the service while locking the project row.

## 7. Transactions

| Operation | Guarantee |
|---|---|
| Create workspace | Workspace, owner membership, role, default weights |
| Create project | Project, creator as Manager, initial members, default workflow, activity |
| Edit workflow | Version check, statuses, transitions, task moves with history, activity |
| Assign several members | All validated and inserted, or none |
| Remove member | Resolutions, status change, history, outbox |
| Change task status | Version check, transition, permission, limit (status row locked), history, assignee effects |
| Publish review | Lock, recompute, snapshot, outbox |
| Rotate refresh token | Lock token row, mark used, insert successor |

Lock order is workspace, project, workflow status (by ID), project member, task, assignment, to limit deadlocks. Deadlock and serialisation failures retry once.

## 8. Migrations, seed, backup

- Prisma migrations, run as `wf_migrator`, with the SQL of DATABASE_SECURITY edited in. `migrate dev` locally, `migrate deploy` in production. Never `db push` against shared data. Destructive changes need your approval.
- Seed: permissions and system roles are an idempotent data migration used in every environment; demo data is development only, runs as `wf_app` through services, and takes credentials from environment variables. Details: DATABASE_SECURITY section 4.
- Backups: nightly encrypted `pg_dump` held off the server, with a scheduled restore test. Point-in-time recovery is a later option.

## 9. Prisma schema

See `backend/prisma/schema.prisma`. IDs and `updated_at` are set by the database.
