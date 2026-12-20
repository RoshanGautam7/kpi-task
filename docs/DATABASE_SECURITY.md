# WorkFlow CRM: Database Security and Integrity

Status: **implemented and tested locally** (2026-11-29). The migrations in `backend/prisma/migrations` and the tests in `backend/tests/database` are authoritative if this text differs. Bootstrap files are `backend/database/roles.sql` and `roles.dev.sql`, run by `npm run db:setup`. Open items D3 to D5 were adopted as proposed.

Differences from the design: database and schema grants and `pg_trgm` are in the migrations rather than the bootstrap; plain and trigram indexes are declared in the Prisma schema.

Related: [DATABASE](DATABASE.md), [SECURITY](SECURITY.md), [BUSINESS_RULES](BUSINESS_RULES.md). This document replaces DATABASE section 6.

## 1. Roles

| Role | Login | Attributes beyond defaults | Owns | Used by | Environments |
|---|:-:|---|---|---|---|
| Cluster superuser | Yes | Superuser | Nothing in the application | Role bootstrap only, by a person | All |
| `wf_migrator` | Yes | `BYPASSRLS`; `CREATEDB` in development and CI only (shadow database) | Database, schema, tables, types | Migrations, system seed, backfills, platform-admin command, test fixtures | All |
| `wf_app` | Yes | **None.** `NOBYPASSRLS`, not an owner, member of no role | Nothing | API requests | All |
| `wf_worker` | Yes | `BYPASSRLS` | Nothing | Background jobs only | All |
| `wf_definer` | No | `BYPASSRLS` | Guard and lookup functions | `SECURITY DEFINER` functions | All |
| `wf_test` | Yes | None. Inherits `wf_app` and has nothing else | Nothing | Isolation and constraint tests | Development and CI only |

Every role is `NOSUPERUSER NOCREATEROLE NOREPLICATION`.

`BYPASSRLS` is justified for three roles only: migrations must read and write all tenants; jobs work across tenants; guard functions must give the same answer whatever context the caller set. `wf_app` never receives it, and never receives membership in a role that has it.

### 1.1 Role creation (elevated, outside Prisma)

Only a superuser (or a role holding both `CREATEROLE` and `BYPASSRLS`) can create these roles. Roles belong to the cluster, so they are **not** Prisma migrations.

- File (Phase 2): `database/bootstrap/roles.sql`, run once per cluster and safe to rerun.
- Run by an operator in production; by an npm script against the local container; by a CI step before migrations.
- Passwords come from the environment or a secret store through `psql` variables. None are committed. Set them with `\password` or pre-hashed SCRAM verifiers so plain text does not reach server logs.
- The existing local volume is kept: the script is run against it, not through container initialisation, which only runs on an empty volume.
- The container's `workflow` superuser remains for bootstrap and is removed from every application connection string.

```sql
-- database/bootstrap/roles.sql  (psql; creation guarded with \gexec for reruns in the real file)
CREATE ROLE wf_migrator LOGIN BYPASSRLS NOSUPERUSER NOCREATEROLE NOREPLICATION;
CREATE ROLE wf_app      LOGIN NOBYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
CREATE ROLE wf_worker   LOGIN BYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
CREATE ROLE wf_definer  NOLOGIN BYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
-- development and CI only
CREATE ROLE wf_test     LOGIN NOBYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
GRANT wf_app TO wf_test WITH INHERIT TRUE, SET FALSE;
ALTER ROLE wf_migrator CREATEDB;  -- development and CI only (shadow database)

-- lets migrations hand functions to wf_definer without inheriting its rights
GRANT wf_definer TO wf_migrator WITH INHERIT FALSE, SET TRUE;

-- per database (:db)
ALTER DATABASE :"db" OWNER TO wf_migrator;
REVOKE ALL ON DATABASE :"db" FROM PUBLIC;
GRANT CONNECT ON DATABASE :"db" TO wf_app, wf_worker;
ALTER SCHEMA public OWNER TO wf_migrator;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO wf_app, wf_worker, wf_definer;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
```

### 1.2 Grants

Granted explicitly by migrations. There are no default privileges for `wf_app`, so a new table is unreachable until granted. `ALTER DEFAULT PRIVILEGES FOR ROLE wf_migrator REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC` applies. No role other than the owner has `TRUNCATE`, `REFERENCES` or `TRIGGER`. No application role has any right on `_prisma_migrations`.

`S` select, `I` insert, `U` update, `D` delete.

| Table | `wf_app` | `wf_worker` |
|---|---|---|
| `users` | S I U | S |
| `user_sessions`, `password_reset_tokens`, `email_verification_tokens` | S I U | S D |
| `refresh_tokens` | S I U | S D |
| `login_events` | S I | S D |
| `permissions` | S | S |
| `roles` | S I U D | S |
| `role_permissions` | S I D | S |
| `workspaces` | S I U | S |
| `workspace_members` | S I U | S |
| `workspace_invitations` | S I U | S U |
| `workspace_member_roles` | S I D | S |
| `projects`, `project_members`, `tasks`, `task_assignees` | S I U | S |
| `workflow_statuses` | S I U | S |
| `workflow_transitions` | S I U D | S |
| `task_checklists`, `task_labels` | S I U D | S |
| `task_comments` | S I U | S |
| `task_attachments` | S I U | S U D |
| `comment_mentions`, `task_label_assignments`, `task_dependencies` | S I D | S |
| `task_comment_revisions`, `task_status_history`, `task_due_date_history` | S I | S |
| `task_quality_ratings` | S I U | S |
| `performance_weight_configs`, `performance_review_responses`, `performance_review_revisions` | S I | S |
| `performance_reviews` | S I U | S |
| `performance_review_items` | S I U D | S |
| `personal_tasks` | S I U D | S I U |
| `personal_task_categories` | S I U D | S |
| `personal_task_recurrences` | S I U D | S U |
| `notifications` | S, `U (read_at)` | S I U D |
| `notification_preferences` | S I U D | S |
| `activity_logs` | S I | S I |
| `audit_logs` | S I | S I |
| `outbox_events` | I | S I U D |
| `job_runs` | none | S I U D |
| `report_exports` | S I | S U D |

The application may not delete: users, workspaces, members, projects, project members, tasks, assignments, workflow statuses, comments, attachments, ratings, reviews, weight configurations, or any history, response, revision or log row.

`wf_definer`: `SELECT` on `users`, `workspaces`, `workspace_members`, `workspace_member_roles`, `workspace_invitations`, `roles`, `permissions`, `projects`, `project_members`, `workflow_statuses`, `workflow_transitions`, `tasks`, `task_assignees`, `audit_logs`; `UPDATE` on `users`, `workspaces`, `workspace_members`, `projects`, `project_members`, `workflow_statuses`, `tasks` (required to take row locks); `DELETE` on `audit_logs`.

Audit retention uses `purge_audit_logs(before timestamptz)`, a definer function that refuses cutoffs newer than the retention period; only `wf_worker` may execute it.

### 1.3 Connections

| Variable (Phase 2) | Role |
|---|---|
| `DATABASE_URL` | `wf_app` |
| `WORKER_DATABASE_URL` | `wf_worker` |
| `MIGRATION_DATABASE_URL` | `wf_migrator`; given to the migration step only, never to the running application |
| `TEST_DATABASE_URL` | `wf_test` |
| `TEST_ADMIN_DATABASE_URL` | `wf_migrator`, test setup only |

`prisma.config.js` reads the migration URL. At startup the API refuses to run if its role is a superuser, has `BYPASSRLS`, owns any table, or belongs to a role that does.

## 2. Transaction context

```js
// lib/tenant: the only code allowed to set context
async function withContext({ userId, workspaceId }, work) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.user_id', ${userId ?? ''}, true),
                                set_config('app.workspace_id', ${workspaceId ?? ''}, true)`;
    return work(tx);
  });
}
```

Rules:

1. `userId` comes only from the verified session. Never from a body, query or header.
2. `workspaceId` is set only after membership is proven: first a user-only context reads the caller's own membership, then the workspace is added. Both values are validated as UUIDs.
3. The setting is always transaction-local (`true`). `SET` and session-level `set_config` are banned, so a pooled connection carries nothing to the next request. After commit the value reads as empty, which maps to `NULL` and matches no row.
4. Contexts do not nest, and no network call happens inside one.
5. Two cases set a workspace without existing membership, both server-derived: **creating a workspace** (the new ID is generated by the server before the insert) and **accepting an invitation** (the ID is returned by the definer token lookup, after the email is checked).
6. Jobs run as `wf_worker`, which ignores context; each job query filters by workspace or user explicitly.
7. A lint rule and test forbid `set_config`, `SET ROLE`, `SET app.` and `$queryRawUnsafe` outside `lib/`.

Limit: RLS trusts the context. Code able to run arbitrary SQL as `wf_app` can set any workspace. RLS defends against missing filters, not against a compromised application.

## 3. Row-Level Security

### 3.1 Coverage

All 45 tables appear in exactly one row. A table missing from this list fails verification.

| Group | Tables | ENABLE | FORCE |
|---|---|:-:|:-:|
| Standard workspace (26) | `workspace_invitations`, `workspace_member_roles`, `projects`, `project_members`, `workflow_statuses`, `workflow_transitions`, `tasks`, `task_assignees`, `task_checklists`, `task_comments`, `task_comment_revisions`, `comment_mentions`, `task_attachments`, `task_labels`, `task_label_assignments`, `task_dependencies`, `task_status_history`, `task_due_date_history`, `task_quality_ratings`, `performance_weight_configs`, `performance_reviews`, `performance_review_items`, `performance_review_responses`, `performance_review_revisions`, `activity_logs`, `report_exports` | Yes | Yes |
| Special (6) | `workspaces`, `workspace_members`, `roles`, `role_permissions`, `audit_logs`, `outbox_events` | Yes | Yes |
| User-owned (5) | `personal_tasks`, `personal_task_categories`, `personal_task_recurrences`, `notifications`, `notification_preferences` | Yes | Yes |
| Global, no RLS (8) | `users`, `user_sessions`, `refresh_tokens`, `password_reset_tokens`, `email_verification_tokens`, `login_events`, `permissions`, `job_runs` | No | No |

The global tables are not tenant-scoped and are needed before any context exists. They are protected by grants and narrow repositories; `job_runs` has no application grant and `permissions` is read-only.

`FORCE` applies policies even to a table owner. `wf_migrator`, the owner, is exempt through `BYPASSRLS`; `FORCE` protects against a future ownership mistake.

### 3.2 Policies

Policies name `wf_app` (inherited by `wf_test`). Any other role without `BYPASSRLS` matches no policy and sees nothing. Grants decide which commands exist; policies decide which rows.

```sql
CREATE FUNCTION app_workspace_id() RETURNS uuid LANGUAGE sql STABLE
  SET search_path = pg_catalog AS
  $$ SELECT nullif(current_setting('app.workspace_id', true), '')::uuid $$;
CREATE FUNCTION app_user_id() RETURNS uuid LANGUAGE sql STABLE
  SET search_path = pg_catalog AS
  $$ SELECT nullif(current_setting('app.user_id', true), '')::uuid $$;
GRANT EXECUTE ON FUNCTION app_workspace_id(), app_user_id() TO wf_app;

-- Standard workspace tables
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'workspace_invitations','workspace_member_roles','projects','project_members','workflow_statuses',
    'workflow_transitions','tasks','task_assignees','task_checklists','task_comments',
    'task_comment_revisions','comment_mentions','task_attachments','task_labels',
    'task_label_assignments','task_dependencies','task_status_history','task_due_date_history',
    'task_quality_ratings','performance_weight_configs','performance_reviews',
    'performance_review_items','performance_review_responses','performance_review_revisions',
    'activity_logs','report_exports']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY tenant ON %I TO wf_app
      USING (workspace_id = app_workspace_id())
      WITH CHECK (workspace_id = app_workspace_id())', t);
  END LOOP;

  FOREACH t IN ARRAY ARRAY[
    'workspaces','workspace_members','roles','role_permissions','audit_logs','outbox_events',
    'personal_tasks','personal_task_categories','personal_task_recurrences','notifications',
    'notification_preferences']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
  END LOOP;

  FOREACH t IN ARRAY ARRAY[
    'personal_tasks','personal_task_categories','personal_task_recurrences',
    'notification_preferences']
  LOOP
    EXECUTE format('CREATE POLICY own ON %I TO wf_app
      USING (user_id = app_user_id()) WITH CHECK (user_id = app_user_id())', t);
  END LOOP;
END $$;

CREATE POLICY own_read ON notifications FOR SELECT TO wf_app USING (user_id = app_user_id());
CREATE POLICY own_update ON notifications FOR UPDATE TO wf_app
  USING (user_id = app_user_id()) WITH CHECK (user_id = app_user_id());

-- Workspaces: the current one, plus those the user actively belongs to (switcher)
CREATE POLICY ws_read ON workspaces FOR SELECT TO wf_app USING (
  id = app_workspace_id() OR id IN (
    SELECT m.workspace_id FROM workspace_members m
     WHERE m.user_id = app_user_id() AND m.status = 'ACTIVE'));
CREATE POLICY ws_insert ON workspaces FOR INSERT TO wf_app WITH CHECK (id = app_workspace_id());
CREATE POLICY ws_update ON workspaces FOR UPDATE TO wf_app
  USING (id = app_workspace_id()) WITH CHECK (id = app_workspace_id());

-- Members: current workspace, plus the user's own rows for reading only
CREATE POLICY member_read ON workspace_members FOR SELECT TO wf_app
  USING (workspace_id = app_workspace_id() OR user_id = app_user_id());
CREATE POLICY member_insert ON workspace_members FOR INSERT TO wf_app
  WITH CHECK (workspace_id = app_workspace_id());
CREATE POLICY member_update ON workspace_members FOR UPDATE TO wf_app
  USING (workspace_id = app_workspace_id()) WITH CHECK (workspace_id = app_workspace_id());

-- Roles: system rows are readable by everyone and writable by no application request
CREATE POLICY role_read ON roles FOR SELECT TO wf_app
  USING (workspace_id IS NULL OR workspace_id = app_workspace_id());
CREATE POLICY role_insert ON roles FOR INSERT TO wf_app
  WITH CHECK (workspace_id = app_workspace_id() AND NOT is_system);
CREATE POLICY role_update ON roles FOR UPDATE TO wf_app
  USING (workspace_id = app_workspace_id() AND NOT is_system)
  WITH CHECK (workspace_id = app_workspace_id() AND NOT is_system);
CREATE POLICY role_delete ON roles FOR DELETE TO wf_app
  USING (workspace_id = app_workspace_id() AND NOT is_system);

CREATE POLICY rp_read ON role_permissions FOR SELECT TO wf_app USING (EXISTS (
  SELECT 1 FROM roles r WHERE r.id = role_id
     AND (r.workspace_id IS NULL OR r.workspace_id = app_workspace_id())));
CREATE POLICY rp_insert ON role_permissions FOR INSERT TO wf_app WITH CHECK (EXISTS (
  SELECT 1 FROM roles r WHERE r.id = role_id
     AND r.workspace_id = app_workspace_id() AND NOT r.is_system));
CREATE POLICY rp_delete ON role_permissions FOR DELETE TO wf_app USING (EXISTS (
  SELECT 1 FROM roles r WHERE r.id = role_id
     AND r.workspace_id = app_workspace_id() AND NOT r.is_system));

-- Audit: platform events have no workspace and cannot be read back by the application
CREATE POLICY audit_read ON audit_logs FOR SELECT TO wf_app
  USING (workspace_id = app_workspace_id());
CREATE POLICY audit_insert ON audit_logs FOR INSERT TO wf_app WITH CHECK (
  (workspace_id = app_workspace_id() OR workspace_id IS NULL)
  AND (actor_user_id IS NULL OR actor_user_id = app_user_id()));

-- Outbox: write-only for the application
CREATE POLICY outbox_insert ON outbox_events FOR INSERT TO wf_app
  WITH CHECK (workspace_id IS NULL OR workspace_id = app_workspace_id());
```

Consequences to handle in code (to be proven in Phase 2):

- Prisma `create` returns the inserted row, which needs read access. Outbox rows and audit rows without a workspace use `createMany`.
- A user-context query on `workspace_members` can return the user's own rows from other workspaces, so repositories still filter by workspace.
- Foreign key checks ignore RLS. Tenant safety of references comes from composite keys and the role guards.
- RLS does not enforce project privacy; that stays in application policy.

### 3.3 Definer functions callable by roles

Owned by `wf_definer`, fixed `search_path`, minimal columns.

```sql
-- Before the invitee has any membership. The caller already holds the secret token.
CREATE FUNCTION find_invitation(p_token_hash text)
  RETURNS TABLE (id uuid, workspace_id uuid, email text, role_id uuid)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS
  $$ SELECT i.id, i.workspace_id, i.email, i.role_id FROM workspace_invitations i
      WHERE i.token_hash = p_token_hash AND i.accepted_at IS NULL AND i.revoked_at IS NULL
        AND i.expired_at IS NULL AND i.expires_at > now() $$;
GRANT EXECUTE ON FUNCTION find_invitation(text) TO wf_app;

-- 730 days is the default retention (BUSINESS_RULES Q5).
CREATE FUNCTION purge_audit_logs(p_before timestamptz) RETURNS bigint
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE removed bigint;
BEGIN
  IF p_before IS NULL OR p_before > now() - interval '730 days' THEN
    RAISE EXCEPTION 'RETENTION_VIOLATION' USING ERRCODE = 'check_violation';
  END IF;
  DELETE FROM audit_logs WHERE created_at < p_before;
  GET DIAGNOSTICS removed = ROW_COUNT;
  RETURN removed;
END $$;
GRANT EXECUTE ON FUNCTION purge_audit_logs(timestamptz) TO wf_worker;
```

Platform-operator listings of account and workspace metadata are added with the phase that needs them (Phase 3 and 14), and added to the manifest then.

## 4. Seeding, migrations and backfills

| Operation | Role | How |
|---|---|---|
| Create roles, extension, database ownership | Superuser | Bootstrap script, section 1.1 |
| Schema migrations, grants, policies, triggers | `wf_migrator` | `prisma migrate deploy` (`migrate dev` locally) |
| Permissions, system roles, their mappings | `wf_migrator` | SQL data migration, idempotent upsert; removal is an explicit reviewed statement |
| Backfill existing rows | `wf_migrator` | Migration or reviewed script: batched, restartable, filtered explicitly by tenant, with before and after counts |
| Grant or revoke platform admin | `wf_migrator` | Server-side command run by an operator |
| Default workflow, default weights, Owner membership | `wf_app` | The service transaction that creates the project or workspace |
| Development demo data | `wf_app` | Script that uses services with tenant context; refuses `NODE_ENV=production` |
| Test fixtures | `wf_migrator` | Setup only; assertions run as `wf_test` |

Upsert targets: `permissions (key)`; system roles `ON CONFLICT (scope, key) WHERE workspace_id IS NULL`; `role_permissions` primary key, `DO NOTHING`.

Triggers stay enabled during backfills. Disabling one needs your approval, happens inside the same transaction, names the trigger (never `ALL`), and is followed by a query proving the invariant still holds. Because `wf_migrator` bypasses RLS, every backfill is reviewed as cross-tenant code.

Migration order: types and tables, constraints and indexes, functions, triggers, grants, RLS, seed. Functions are handed to `wf_definer` inside the migration:

```sql
GRANT CREATE ON SCHEMA public TO wf_definer;
ALTER FUNCTION guard_assignment() OWNER TO wf_definer;  -- repeat for each definer function
REVOKE CREATE ON SCHEMA public FROM wf_definer;
```

Changing such a function later runs under `SET ROLE wf_definer` with the same temporary grant.

## 5. Triggers

Conventions: `BEFORE` triggers run in name order, so names are prefixed `trg_10_` (immutability), `trg_20_` (guards), `trg_90_` (timestamps). Guard functions are `SECURITY DEFINER` with a fixed `search_path`. Errors use `check_violation` and a stable code that services map to API errors. Guards that read other rows **lock first, then check in a separate statement**, so the check sees work committed while waiting. This relies on the default `READ COMMITTED` isolation.

### 5.1 `updated_at`

The database is authoritative: the value is set on insert and on every update, replacing anything a client sends.

```sql
CREATE FUNCTION set_updated_at() RETURNS trigger LANGUAGE plpgsql
  SET search_path = pg_catalog AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['users','workspaces','workspace_members','roles','projects',
    'project_members','workflow_statuses','tasks','task_checklists','personal_tasks',
    'personal_task_recurrences','performance_reviews','notification_preferences']
  LOOP
    EXECUTE format('CREATE TRIGGER trg_90_updated_at BEFORE INSERT OR UPDATE ON %I
      FOR EACH ROW EXECUTE FUNCTION set_updated_at()', t);
  END LOOP;
END $$;
```

### 5.2 Assignments (corrected)

Fixes: the user row is now locked (race with deactivation); a removed row can never be reactivated; the trigger fires on every update; project and task are locked. `task_id`, `project_id` and `project_member_id` are immutable (section 6), which closes repointing.

```sql
CREATE FUNCTION guard_assignment() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public AS $$
DECLARE needs_active boolean;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD.removed_at IS NOT NULL THEN
      RAISE EXCEPTION 'ASSIGNMENT_CLOSED' USING ERRCODE = 'check_violation';
    END IF;
    -- Unassigning is always allowed, including during removal from archived projects.
    IF NEW.removed_at IS NOT NULL THEN
      RETURN NEW;
    END IF;
    -- Marking done may apply to a suspended member; any other state needs an active one.
    needs_active := NEW.status IS DISTINCT FROM OLD.status AND NEW.status <> 'DONE';
  ELSE
    IF NEW.removed_at IS NOT NULL THEN
      RAISE EXCEPTION 'ASSIGNMENT_CLOSED' USING ERRCODE = 'check_violation';
    END IF;
    needs_active := true;
  END IF;

  -- Lock order: project, member, task.
  PERFORM 1 FROM projects p
   WHERE p.id = NEW.project_id AND p.workspace_id = NEW.workspace_id
     AND p.deleted_at IS NULL AND p.archived_at IS NULL
     FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'TASK_NOT_ASSIGNABLE' USING ERRCODE = 'check_violation';
  END IF;

  IF needs_active THEN
    PERFORM 1
      FROM project_members pm
      JOIN workspace_members wm ON wm.id = pm.workspace_member_id
      JOIN users u ON u.id = wm.user_id
     WHERE pm.id = NEW.project_member_id AND pm.project_id = NEW.project_id
       AND pm.workspace_id = NEW.workspace_id
       AND pm.status = 'ACTIVE' AND wm.status = 'ACTIVE' AND u.status = 'ACTIVE'
       FOR SHARE OF pm, wm, u;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'ASSIGNEE_NOT_ACTIVE_MEMBER' USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  PERFORM 1 FROM tasks t
   WHERE t.id = NEW.task_id AND t.project_id = NEW.project_id AND t.deleted_at IS NULL
     FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'TASK_NOT_ASSIGNABLE' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_20_assignment BEFORE INSERT OR UPDATE ON task_assignees
  FOR EACH ROW EXECUTE FUNCTION guard_assignment();
```

### 5.3 Membership

```sql
CREATE FUNCTION guard_project_member_active() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public AS $$
BEGIN
  IF NEW.status = 'ACTIVE' AND (TG_OP = 'INSERT' OR OLD.status <> 'ACTIVE') THEN
    PERFORM 1 FROM workspace_members wm
     WHERE wm.id = NEW.workspace_member_id AND wm.workspace_id = NEW.workspace_id
       AND wm.status = 'ACTIVE'
       FOR SHARE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'MEMBER_NOT_ACTIVE' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_20_pm_active BEFORE INSERT OR UPDATE OF status ON project_members
  FOR EACH ROW EXECUTE FUNCTION guard_project_member_active();

CREATE FUNCTION guard_project_member_removal() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public AS $$
BEGIN
  IF OLD.status = 'ACTIVE' AND NEW.status = 'REMOVED' AND EXISTS (
    SELECT 1 FROM task_assignees a JOIN tasks t ON t.id = a.task_id
     WHERE a.project_member_id = NEW.id AND a.removed_at IS NULL AND a.status <> 'DONE'
       AND t.deleted_at IS NULL AND t.status_category NOT IN ('COMPLETED','CANCELLED'))
  THEN
    RAISE EXCEPTION 'MEMBER_HAS_OPEN_ASSIGNMENTS' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_21_pm_removal BEFORE UPDATE OF status ON project_members
  FOR EACH ROW EXECUTE FUNCTION guard_project_member_removal();

CREATE FUNCTION guard_workspace_member_removal() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public AS $$
BEGIN
  IF NEW.status = 'REMOVED' AND OLD.status <> 'REMOVED' AND EXISTS (
    SELECT 1 FROM project_members pm
     WHERE pm.workspace_member_id = NEW.id AND pm.status = 'ACTIVE')
  THEN
    RAISE EXCEPTION 'MEMBER_HAS_ACTIVE_PROJECTS' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_20_wm_removal BEFORE UPDATE OF status ON workspace_members
  FOR EACH ROW EXECUTE FUNCTION guard_workspace_member_removal();

-- At commit, a live workspace has an active Owner.
CREATE FUNCTION assert_workspace_owner() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public AS $$
DECLARE ws uuid;
BEGIN
  IF TG_TABLE_NAME = 'workspaces' THEN ws := NEW.id;
  ELSIF TG_OP = 'DELETE' THEN ws := OLD.workspace_id;
  ELSE ws := NEW.workspace_id;
  END IF;

  PERFORM 1 FROM workspaces w WHERE w.id = ws AND w.deleted_at IS NULL FOR NO KEY UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM workspace_members wm
      JOIN workspace_member_roles mr ON mr.workspace_member_id = wm.id
      JOIN roles r ON r.id = mr.role_id
     WHERE wm.workspace_id = ws AND wm.status = 'ACTIVE'
       AND r.workspace_id IS NULL AND r.scope = 'WORKSPACE' AND r.key = 'owner')
  THEN
    RAISE EXCEPTION 'LAST_OWNER' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER trg_owner_ws AFTER INSERT OR UPDATE OF deleted_at ON workspaces
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION assert_workspace_owner();
CREATE CONSTRAINT TRIGGER trg_owner_member AFTER UPDATE OF status ON workspace_members
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION assert_workspace_owner();
CREATE CONSTRAINT TRIGGER trg_owner_role AFTER UPDATE OR DELETE ON workspace_member_roles
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION assert_workspace_owner();
```

A platform suspension of the only Owner's account stays possible; rule AC-4 (self-deactivation) is enforced by the service.

### 5.4 Roles and permissions

```sql
CREATE FUNCTION guard_role_reference() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public AS $$
BEGIN
  PERFORM 1 FROM roles r
   WHERE r.id = NEW.role_id AND r.scope::text = TG_ARGV[0]
     AND (r.workspace_id IS NULL OR r.workspace_id = NEW.workspace_id);
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ROLE_NOT_ALLOWED' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_20_role BEFORE INSERT OR UPDATE OF role_id ON project_members
  FOR EACH ROW EXECUTE FUNCTION guard_role_reference('PROJECT');
CREATE TRIGGER trg_20_role BEFORE INSERT OR UPDATE OF role_id ON workspace_member_roles
  FOR EACH ROW EXECUTE FUNCTION guard_role_reference('WORKSPACE');
CREATE TRIGGER trg_20_role BEFORE INSERT OR UPDATE OF role_id ON workspace_invitations
  FOR EACH ROW EXECUTE FUNCTION guard_role_reference('WORKSPACE');

-- A project role holds project permissions only. A workspace role may hold both
-- (a project permission held there applies to every project).
CREATE FUNCTION guard_permission_scope() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM roles r, permissions p
              WHERE r.id = NEW.role_id AND p.id = NEW.permission_id
                AND r.scope = 'PROJECT' AND p.scope <> 'PROJECT')
  THEN
    RAISE EXCEPTION 'PERMISSION_SCOPE_MISMATCH' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_20_scope BEFORE INSERT OR UPDATE ON role_permissions
  FOR EACH ROW EXECUTE FUNCTION guard_permission_scope();
```

### 5.5 Tasks and workflow

```sql
-- A task may enter, or be restored into, a live status only.
CREATE FUNCTION guard_task_status() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public AS $$
BEGIN
  IF NEW.deleted_at IS NULL AND (TG_OP = 'INSERT'
       OR NEW.status_id <> OLD.status_id OR OLD.deleted_at IS NOT NULL) THEN
    PERFORM 1 FROM workflow_statuses s
     WHERE s.id = NEW.status_id AND s.project_id = NEW.project_id AND s.archived_at IS NULL
       FOR SHARE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'STATUS_ARCHIVED' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_20_status BEFORE INSERT OR UPDATE OF status_id, deleted_at ON tasks
  FOR EACH ROW EXECUTE FUNCTION guard_task_status();

-- Reopening or restoring must not leave open work with someone who has left.
CREATE FUNCTION guard_task_reopen() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public AS $$
BEGIN
  IF NEW.deleted_at IS NULL AND NEW.status_category NOT IN ('COMPLETED','CANCELLED')
     AND (OLD.deleted_at IS NOT NULL OR OLD.status_category IN ('COMPLETED','CANCELLED')) THEN
    PERFORM 1 FROM task_assignees a JOIN project_members pm ON pm.id = a.project_member_id
     WHERE a.task_id = NEW.id AND a.removed_at IS NULL AND a.status <> 'DONE'
       FOR SHARE OF pm;
    IF EXISTS (
      SELECT 1 FROM task_assignees a
        JOIN project_members pm ON pm.id = a.project_member_id
        JOIN workspace_members wm ON wm.id = pm.workspace_member_id
       WHERE a.task_id = NEW.id AND a.removed_at IS NULL AND a.status <> 'DONE'
         AND (pm.status <> 'ACTIVE' OR wm.status = 'REMOVED'))
    THEN
      RAISE EXCEPTION 'TASK_HAS_FORMER_ASSIGNEES' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_21_reopen BEFORE UPDATE OF status_id, status_category, deleted_at ON tasks
  FOR EACH ROW EXECUTE FUNCTION guard_task_reopen();

CREATE FUNCTION guard_status_archive() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public AS $$
BEGIN
  IF OLD.archived_at IS NULL AND NEW.archived_at IS NOT NULL AND EXISTS (
    SELECT 1 FROM tasks t WHERE t.status_id = NEW.id AND t.deleted_at IS NULL)
  THEN
    RAISE EXCEPTION 'STATUS_IN_USE' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_20_archive BEFORE UPDATE OF archived_at ON workflow_statuses
  FOR EACH ROW EXECUTE FUNCTION guard_status_archive();

-- At commit, every project has a usable workflow.
CREATE FUNCTION assert_project_workflow() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public AS $$
DECLARE pid uuid; defaults int; completed int; cancelled int; live int;
BEGIN
  IF TG_TABLE_NAME = 'projects' THEN pid := NEW.id; ELSE pid := NEW.project_id; END IF;
  -- Serialises concurrent workflow edits, preventing both removing "the other one".
  PERFORM 1 FROM projects WHERE id = pid FOR NO KEY UPDATE;
  SELECT count(*) FILTER (WHERE is_default),
         count(*) FILTER (WHERE category = 'COMPLETED'),
         count(*) FILTER (WHERE category = 'CANCELLED'),
         count(*)
    INTO defaults, completed, cancelled, live
    FROM workflow_statuses WHERE project_id = pid AND archived_at IS NULL;
  IF defaults <> 1 OR completed = 0 OR cancelled = 0 OR live > 20 THEN
    RAISE EXCEPTION 'WORKFLOW_INVALID' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER trg_workflow_project AFTER INSERT ON projects
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION assert_project_workflow();
CREATE CONSTRAINT TRIGGER trg_workflow_status AFTER INSERT OR UPDATE ON workflow_statuses
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION assert_project_workflow();

CREATE FUNCTION guard_transition() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, public AS $$
DECLARE f record; t record;
BEGIN
  SELECT category, archived_at INTO f FROM workflow_statuses WHERE id = NEW.from_status_id FOR SHARE;
  SELECT category, archived_at INTO t FROM workflow_statuses WHERE id = NEW.to_status_id FOR SHARE;
  IF f.archived_at IS NOT NULL OR t.archived_at IS NOT NULL THEN
    RAISE EXCEPTION 'STATUS_ARCHIVED' USING ERRCODE = 'check_violation';
  END IF;
  IF f.category = 'COMPLETED' AND t.category IN ('REVIEW','BLOCKED','CANCELLED') THEN
    RAISE EXCEPTION 'TRANSITION_NOT_ALLOWED' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_20_transition BEFORE INSERT OR UPDATE ON workflow_transitions
  FOR EACH ROW EXECUTE FUNCTION guard_transition();
```

Allowed transitions per request, status change permissions and work-in-progress limits remain service rules, applied with the status row locked.

### 5.6 Deletion, privileges and published reviews

```sql
-- PT-6. Runs as the caller, so RLS limits it to the owner's rows.
CREATE FUNCTION uncategorise_before_delete() RETURNS trigger LANGUAGE plpgsql
  SET search_path = pg_catalog, public AS $$
BEGIN
  UPDATE personal_tasks SET category_id = NULL
   WHERE user_id = OLD.user_id AND category_id = OLD.id;
  UPDATE personal_task_recurrences SET category_id = NULL
   WHERE user_id = OLD.user_id AND category_id = OLD.id;
  RETURN OLD;
END $$;
CREATE TRIGGER trg_20_uncategorise BEFORE DELETE ON personal_task_categories
  FOR EACH ROW EXECUTE FUNCTION uncategorise_before_delete();

-- AC-5 and permanent rows.
CREATE FUNCTION forbid_operation() RETURNS trigger LANGUAGE plpgsql
  SET search_path = pg_catalog AS $$
BEGIN
  RAISE EXCEPTION 'OPERATION_NOT_ALLOWED on %', TG_TABLE_NAME USING ERRCODE = 'check_violation';
END $$;
CREATE TRIGGER trg_10_no_delete BEFORE DELETE ON users
  FOR EACH ROW EXECUTE FUNCTION forbid_operation();

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['activity_logs','audit_logs','task_status_history',
    'task_due_date_history','task_comment_revisions','performance_review_responses',
    'performance_review_revisions','performance_weight_configs']
  LOOP
    EXECUTE format('CREATE TRIGGER trg_10_append_only BEFORE UPDATE ON %I
      FOR EACH ROW EXECUTE FUNCTION forbid_operation()', t);
  END LOOP;
END $$;

-- Invoker rights on purpose: current_user is the connected role.
CREATE FUNCTION guard_platform_admin() RETURNS trigger LANGUAGE plpgsql
  SET search_path = pg_catalog AS $$
BEGIN
  IF current_user <> 'wf_migrator' AND (
       (TG_OP = 'INSERT' AND NEW.is_platform_admin)
       OR (TG_OP = 'UPDATE' AND NEW.is_platform_admin <> OLD.is_platform_admin)) THEN
    RAISE EXCEPTION 'PLATFORM_ADMIN_PROTECTED' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_10_platform_admin BEFORE INSERT OR UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION guard_platform_admin();

CREATE FUNCTION guard_published_review() RETURNS trigger LANGUAGE plpgsql
  SET search_path = pg_catalog AS $$
BEGIN
  IF OLD.status = 'PUBLISHED' AND (NEW.status <> 'PUBLISHED' OR NEW.deleted_at IS NOT NULL) THEN
    RAISE EXCEPTION 'REVIEW_PUBLISHED' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_20_published BEFORE UPDATE ON performance_reviews
  FOR EACH ROW EXECUTE FUNCTION guard_published_review();
```

"An Active project keeps a Manager" (PR-3, PM-7) and "published review edits store a revision" (PF-5) remain service rules under row locks.

## 6. Immutable fields

Two layers: foreign keys use `ON UPDATE NO ACTION`, so a key change can never cascade; and a trigger rejects the change itself, for every role.

```sql
CREATE FUNCTION forbid_column_change() RETURNS trigger LANGUAGE plpgsql
  SET search_path = pg_catalog AS $$
DECLARE col text;
BEGIN
  FOREACH col IN ARRAY TG_ARGV LOOP
    IF (to_jsonb(OLD) -> col) IS DISTINCT FROM (to_jsonb(NEW) -> col) THEN
      RAISE EXCEPTION 'IMMUTABLE_COLUMN %.%', TG_TABLE_NAME, col USING ERRCODE = 'check_violation';
    END IF;
  END LOOP;
  RETURN NEW;
END $$;
-- One per table:
-- CREATE TRIGGER trg_10_immutable BEFORE UPDATE ON <table>
--   FOR EACH ROW EXECUTE FUNCTION forbid_column_change(<columns>);
```

| Table | Immutable columns, in addition to `id` where present |
|---|---|
| `users` | `created_at` |
| `workspaces` | `created_at` |
| `workspace_members` | `workspace_id`, `user_id` |
| `workspace_invitations` | `workspace_id`, `email`, `invited_by_member_id` |
| `roles` | `workspace_id`, `scope`, `key`, `is_system` |
| `permissions` | `key`, `scope` |
| `role_permissions` | `role_id`, `permission_id` |
| `workspace_member_roles` | `workspace_id`, `workspace_member_id`, `role_id` |
| `projects` | `workspace_id`, `created_by_member_id` |
| `project_members` | `workspace_id`, `project_id`, `workspace_member_id` |
| `workflow_statuses` | `workspace_id`, `project_id`, **`category`** |
| `workflow_transitions` | `workspace_id`, `project_id`, `from_status_id`, `to_status_id` |
| `tasks` | `workspace_id`, `project_id`, `created_by_member_id` |
| `task_assignees` | `workspace_id`, `project_id`, `task_id`, `project_member_id`, `assigned_by_member_id`, `assigned_at` |
| `task_checklists`, `task_attachments` | `workspace_id`, `project_id`, `task_id` |
| `task_comments` | `workspace_id`, `project_id`, `task_id`, `author_member_id` |
| `comment_mentions` | `workspace_id`, `project_id`, `comment_id`, `project_member_id` |
| `task_labels` | `workspace_id`, `project_id` |
| `task_label_assignments` | `workspace_id`, `project_id`, `task_id`, `label_id` |
| `task_dependencies` | `workspace_id`, `project_id`, `task_id`, `depends_on_task_id` |
| `task_quality_ratings` | `workspace_id`, `project_id`, `task_id`, `assignee_id`, `rating`, `rated_by_member_id` |
| `performance_reviews` | `workspace_id`, `project_id`, `reviewee_member_id`, `evaluator_member_id`, `period_type`, `period_start`, `period_end` |
| `performance_review_items` | `workspace_id`, `review_id`, `criterion` |
| `personal_tasks`, `personal_task_categories`, `personal_task_recurrences` | `user_id` |
| `notifications` | `user_id`, `workspace_id` |
| `notification_preferences` | `user_id`, `type` |
| `report_exports` | `workspace_id`, `requested_by_member_id` |
| Append-only tables | Entire row (section 5.6) |

## 7. Constraints and indexes

### 7.1 Existing, retained

```sql
CREATE UNIQUE INDEX uq_workspace_slug_live ON workspaces (lower(slug)) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX uq_system_role ON roles (scope, key) WHERE workspace_id IS NULL;
CREATE UNIQUE INDEX uq_active_assignment ON task_assignees (task_id, project_member_id) WHERE removed_at IS NULL;
CREATE UNIQUE INDEX uq_pending_invite ON workspace_invitations (workspace_id, lower(email))
  WHERE accepted_at IS NULL AND revoked_at IS NULL AND expired_at IS NULL;
CREATE UNIQUE INDEX uq_current_rating ON task_quality_ratings (assignee_id) WHERE superseded_at IS NULL;
CREATE UNIQUE INDEX uq_live_review ON performance_reviews
  (workspace_id, reviewee_member_id, evaluator_member_id, project_id, period_type, period_start)
  NULLS NOT DISTINCT WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX uq_status_name ON workflow_statuses (project_id, lower(name)) WHERE archived_at IS NULL;
CREATE UNIQUE INDEX uq_default_status ON workflow_statuses (project_id) WHERE is_default;

ALTER TABLE users ADD CONSTRAINT ck_email_lower CHECK (email = lower(email));
ALTER TABLE projects ADD CONSTRAINT ck_project_dates CHECK (due_date IS NULL OR start_date IS NULL OR due_date >= start_date);
ALTER TABLE tasks ADD CONSTRAINT ck_task_dates CHECK (due_date IS NULL OR start_date IS NULL OR due_date >= start_date);
ALTER TABLE tasks ADD CONSTRAINT ck_task_hours CHECK (estimated_hours IS NULL OR estimated_hours >= 0);
ALTER TABLE tasks ADD CONSTRAINT ck_task_completed CHECK ((status_category = 'COMPLETED') = (completed_at IS NOT NULL));
ALTER TABLE workflow_statuses ADD CONSTRAINT ck_wip CHECK (wip_limit IS NULL OR (wip_limit >= 1 AND category NOT IN ('COMPLETED','CANCELLED')));
ALTER TABLE workflow_statuses ADD CONSTRAINT ck_default_status CHECK (NOT is_default OR (category IN ('BACKLOG','UNSTARTED') AND archived_at IS NULL));
ALTER TABLE workflow_transitions ADD CONSTRAINT ck_transition_distinct CHECK (from_status_id <> to_status_id);
ALTER TABLE task_assignees ADD CONSTRAINT ck_assignee_done CHECK ((status = 'DONE') = (completed_at IS NOT NULL));
ALTER TABLE task_assignees ADD CONSTRAINT ck_weight CHECK (contribution_weight IS NULL OR (contribution_weight > 0 AND contribution_weight <= 1));
ALTER TABLE task_dependencies ADD CONSTRAINT ck_no_self CHECK (task_id <> depends_on_task_id);
ALTER TABLE task_quality_ratings ADD CONSTRAINT ck_rating CHECK (rating BETWEEN 1 AND 5);
ALTER TABLE activity_logs ADD CONSTRAINT ck_task_needs_project CHECK (task_id IS NULL OR project_id IS NOT NULL);
ALTER TABLE performance_weight_configs ADD CONSTRAINT ck_weights CHECK (
  quality >= 0 AND on_time >= 0 AND completion >= 0 AND collaboration >= 0 AND manager_evaluation >= 0
  AND quality + on_time + completion + collaboration + manager_evaluation = 100);
ALTER TABLE performance_reviews ADD CONSTRAINT ck_period CHECK (period_end >= period_start);
ALTER TABLE performance_reviews ADD CONSTRAINT ck_no_self_review CHECK (reviewee_member_id <> evaluator_member_id);
```

### 7.2 Added

```sql
ALTER TABLE roles ADD CONSTRAINT ck_role_system CHECK (is_system = (workspace_id IS NULL));
ALTER TABLE users ADD CONSTRAINT ck_theme CHECK (theme IN ('light','dark','system'));
ALTER TABLE workspace_invitations ADD CONSTRAINT ck_invite_email CHECK (email = lower(email));
ALTER TABLE workspaces ADD CONSTRAINT ck_week_start CHECK (week_starts_on BETWEEN 1 AND 7);

-- Names and titles are not blank and stay within limits
ALTER TABLE users ADD CONSTRAINT ck_full_name CHECK (char_length(btrim(full_name)) BETWEEN 1 AND 200);
ALTER TABLE workspaces ADD CONSTRAINT ck_ws_name CHECK (char_length(btrim(name)) BETWEEN 1 AND 200);
ALTER TABLE roles ADD CONSTRAINT ck_role_name CHECK (char_length(btrim(name)) BETWEEN 1 AND 100);
ALTER TABLE projects ADD CONSTRAINT ck_project_name CHECK (char_length(btrim(name)) BETWEEN 1 AND 200);
ALTER TABLE workflow_statuses ADD CONSTRAINT ck_status_name CHECK (char_length(btrim(name)) BETWEEN 1 AND 40);
ALTER TABLE workflow_statuses ADD CONSTRAINT ck_status_position CHECK (position >= 0);
ALTER TABLE tasks ADD CONSTRAINT ck_task_title CHECK (char_length(btrim(title)) BETWEEN 1 AND 300);
ALTER TABLE task_checklists ADD CONSTRAINT ck_item_title CHECK (char_length(btrim(title)) BETWEEN 1 AND 300);
ALTER TABLE task_labels ADD CONSTRAINT ck_label_name CHECK (char_length(btrim(name)) BETWEEN 1 AND 50);
ALTER TABLE task_comments ADD CONSTRAINT ck_comment_body CHECK (char_length(btrim(body)) BETWEEN 1 AND 10000);
ALTER TABLE personal_tasks ADD CONSTRAINT ck_personal_title CHECK (char_length(btrim(title)) BETWEEN 1 AND 300);
ALTER TABLE personal_task_categories ADD CONSTRAINT ck_category_name CHECK (char_length(btrim(name)) BETWEEN 1 AND 50);
ALTER TABLE personal_task_recurrences ADD CONSTRAINT ck_recurrence_title CHECK (char_length(btrim(title)) BETWEEN 1 AND 300);

-- State and timestamp agreement
ALTER TABLE projects ADD CONSTRAINT ck_project_completed CHECK ((status = 'COMPLETED') = (completed_at IS NOT NULL));
ALTER TABLE tasks ADD CONSTRAINT ck_task_completer CHECK (completed_by_member_id IS NULL OR completed_at IS NOT NULL);
ALTER TABLE workspace_members ADD CONSTRAINT ck_wm_removed CHECK ((status = 'REMOVED') = (removed_at IS NOT NULL));
ALTER TABLE project_members ADD CONSTRAINT ck_pm_removed CHECK ((status = 'REMOVED') = (removed_at IS NOT NULL));
ALTER TABLE task_assignees ADD CONSTRAINT ck_assignee_remover CHECK (removed_by_member_id IS NULL OR removed_at IS NOT NULL);
ALTER TABLE task_checklists ADD CONSTRAINT ck_item_completer CHECK (completed_by_member_id IS NULL OR completed_at IS NOT NULL);
ALTER TABLE personal_tasks ADD CONSTRAINT ck_personal_completed CHECK ((status = 'COMPLETED') = (completed_at IS NOT NULL));
ALTER TABLE task_status_history ADD CONSTRAINT ck_history_from CHECK (
  num_nulls(from_status_id, from_status_name, from_category) IN (0, 3));

-- Performance
ALTER TABLE performance_reviews ADD CONSTRAINT ck_review_published CHECK (
  (status = 'PUBLISHED' AND published_at IS NOT NULL AND published_by_member_id IS NOT NULL
     AND metrics_snapshot IS NOT NULL AND deleted_at IS NULL)
  OR (status = 'DRAFT' AND published_at IS NULL AND published_by_member_id IS NULL));
ALTER TABLE performance_reviews ADD CONSTRAINT ck_overall CHECK (overall_score IS NULL OR overall_score BETWEEN 0 AND 100);
ALTER TABLE performance_review_items ADD CONSTRAINT ck_item_values CHECK (
  weight BETWEEN 0 AND 100 AND (score IS NULL OR score BETWEEN 0 AND 100));
ALTER TABLE performance_weight_configs ADD CONSTRAINT ck_config_version CHECK (version >= 1);

-- Files, recurrence, delivery
ALTER TABLE task_attachments ADD CONSTRAINT ck_size CHECK (size_bytes > 0);
ALTER TABLE personal_task_recurrences ADD CONSTRAINT ck_recurrence CHECK (
  "interval" >= 1 AND (day_of_month IS NULL OR day_of_month BETWEEN 1 AND 31)
  AND (weekdays IS NULL OR weekdays <@ ARRAY[1,2,3,4,5,6,7]::smallint[])
  AND (ends_on IS NULL OR ends_on >= starts_on));
ALTER TABLE outbox_events ADD CONSTRAINT ck_outbox_attempts CHECK (attempts >= 0);
ALTER TABLE job_runs ADD CONSTRAINT ck_job_attempts CHECK (attempts >= 1);

-- Indexes
CREATE INDEX ix_pm_role ON project_members (role_id);
CREATE INDEX ix_invite_role ON workspace_invitations (role_id);
CREATE INDEX ix_history_to ON task_status_history (to_status_id);
CREATE INDEX ix_history_from ON task_status_history (from_status_id);
CREATE INDEX ix_transition_to ON workflow_transitions (to_status_id);
CREATE INDEX ix_personal_category ON personal_tasks (user_id, category_id);
CREATE INDEX ix_recurrence_category ON personal_task_recurrences (user_id, category_id);
CREATE INDEX ix_review_project ON performance_reviews (workspace_id, project_id);
CREATE INDEX ix_project_name_trgm ON projects USING gin (name gin_trgm_ops);
CREATE INDEX ix_task_title_trgm ON tasks USING gin (title gin_trgm_ops);
CREATE INDEX ix_personal_title_trgm ON personal_tasks USING gin (title gin_trgm_ops);
```

Remaining unindexed foreign keys are actor columns on rows whose referenced member is never deleted. Revisit them with query plans in Phase 13.

### 7.3 PT-6 resolution

The composite key `(user_id, category_id)` with no action blocked deleting a used category, contradicting PT-6.

| Option | Verdict |
|---|---|
| `ON DELETE SET NULL` on the composite key | Rejected: would also null `user_id` |
| `ON DELETE SET NULL (category_id)` in raw SQL | Rejected: Prisma cannot express it, so the schema and database would disagree |
| Single-column key to the category | Rejected: loses the proof that task and category share an owner |
| Service clears tasks first | Rejected alone: other callers could still fail or diverge |
| **Trigger clears `category_id` before delete** | **Chosen:** keeps the owner-proving key, works for every caller, stays under RLS, and fails closed |

## 8. Prisma and raw SQL

Changes to make to the schema in Phase 2 (the proposal in DATABASE section 9 is not yet edited):

| # | Change |
|---|---|
| P1 | Every UUID `id`: `@default(dbgenerated("gen_random_uuid()")) @db.Uuid` |
| P2 | Every `updatedAt`: `@default(now()) @updatedAt` |
| P3 | Every relation: `onUpdate: NoAction` |
| P4 | `TaskStatusHistory`: both status relations include the category, referencing `WorkflowStatus (workspaceId, projectId, id, category)`, so a recorded category cannot contradict its status |
| P5 | Declare the plain indexes of section 7.2 as `@@index`; partial, expression and GIN indexes stay in SQL |

**IDs.** The database default covers Prisma, raw SQL, seeds and backfills. A service may supply an ID it generated (workspace creation needs it before the insert).

**`updated_at`.** Set by trigger for every writer. Prisma may send a value; it is replaced. No SQL sets it by hand.

**Raw SQL rules.** Only in repositories; tagged-template parameters only; inside the context wrapper for tenant and user data; no `$queryRawUnsafe` or `$executeRawUnsafe` with input; no `SET`, `SET ROLE` or `set_config`; jobs filter tenants explicitly. Constraints, triggers, grants and RLS apply identically to raw SQL and Prisma, which is why integrity lives in the database. Services still validate first to give good error messages.

**Errors.** Services map `check_violation` codes, unique violations and foreign key violations to API errors; database text is never returned.

## 9. Verification plan

Prisma drift detection is supplementary only: the review showed it reports no difference when triggers and policies are present or absent.

### 9.1 Setup

1. Disposable PostgreSQL 18. Superuser runs bootstrap; `wf_migrator` migrates and seeds.
2. Tests connect as `wf_test`. The suite **aborts** unless `current_user` is `wf_test`, not superuser, without `BYPASSRLS`, and owning nothing.
3. Fixtures (two workspaces, two projects in one of them, two users each) are created with the admin connection.
4. A committed manifest, `database/expected.js`, lists every table, policy, trigger, function, grant, constraint and index.

### 9.2 Catalogue checks (compare in both directions: missing and unexpected both fail)

| ID | Check | Source |
|---|---|---|
| C1 | Role attributes and memberships | `pg_roles`, `pg_auth_members` |
| C2 | Every table is classified; RLS enabled and forced exactly as in 3.1 | `pg_class` |
| C3 | Policy name, command, roles, `USING`, `WITH CHECK` | `pg_policies` |
| C4 | Table and column privileges of every role; nothing for `PUBLIC`; no role owns objects except `wf_migrator` and definer functions | `information_schema`, `has_table_privilege`, `has_column_privilege` |
| C5 | Triggers present, enabled, with timing, events, deferral and function | `pg_trigger` |
| C6 | Function owner, definer flag, fixed `search_path`, `EXECUTE` grants, body hash | `pg_proc` |
| C7 | Constraints with definitions, all validated; every foreign key has update action "no action" and the expected delete action | `pg_constraint` |
| C8 | Indexes with definitions, all valid | `pg_indexes`, `pg_index` |

### 9.3 Behaviour tests (as `wf_test`)

| ID | Test |
|---|---|
| B1 | For each of 37 RLS tables: no context returns no rows and rejects inserts |
| B2 | For each workspace table: context A cannot select, insert, update or delete B rows, including `UPDATE` without a filter |
| B3 | For each user-owned table: the same between two users |
| B4 | Special policies: switcher reads, system roles not writable, platform audit rows insertable but unreadable, outbox write-only, notifications updatable in `read_at` only |
| B5 | Context is empty after commit, after rollback, and for the next use of the same pooled connection |
| B6 | Each denied privilege in 1.2 fails with `42501`, including truncate, schema changes, disabling a trigger and `SET ROLE` |
| B7 | Workspace creation and invitation acceptance succeed through the wrapper |
| B8 | Prisma `create`, `createMany`, `update`, `delete` and raw inserts work under the grants, and fill `id` and `updated_at` |
| B9 | Platform admin flag cannot be set; only the operator command can |
| B10 | Seed run twice adds nothing; the application cannot change system roles or permissions |

### 9.4 Integrity tests

Every trigger error code and every check constraint gets at least one rejected case **and** one accepted case. Every immutable column in section 6 gets a rejected update. The 25 review gaps map as follows:

| Review gap | Control | Test |
|---|---|---|
| Missing RLS; inert policies | 3 | C2, C3, B1–B3 |
| Cross-workspace role on project member, member role, invitation (3) | `guard_role_reference` | G1 |
| Workspace role on project member | same | G1 |
| Custom role marked system | `ck_role_system` | G2 |
| Removed member added to project | `guard_project_member_active` | G3 |
| Member removed while in projects | `guard_workspace_member_removal` | G4 |
| Finished assignment reactivated | `guard_assignment` | G5 |
| Assignment repointed | Immutable columns | G6 |
| Reopen with former assignee | `guard_task_reopen` | G7 |
| Last owner removed | `assert_workspace_owner` | G8 |
| Category changed, and cascaded to tasks (2) | Immutable `category`, `NO ACTION` | G9 |
| New task in archived status | `guard_task_status` | G10 |
| Archive status holding tasks | `guard_status_archive` | G11 |
| No default; no Completed status (2) | `assert_project_workflow` | G12 |
| Blank status name | `ck_status_name` | G13 |
| History category contradiction | Change P4 | G14 |
| Published review incomplete | `ck_review_published` | G15 |
| Negative file size; zero interval (2) | Checks | G16 |
| Category deletion blocked | PT-6 trigger | G17 |
| User hard delete | No grant, `trg_10_no_delete` | G18 |
| Tenant key rewritten | Immutable columns, `NO ACTION` | G19 |
| Deactivation race | User row lock | R3 |

### 9.5 Concurrency tests (two real connections, both orders)

| ID | Race | Must hold |
|---|---|---|
| R1 | Assign and remove project member | No open assignment for a removed member |
| R2 | Add to project and remove from workspace | No active project member for a removed member |
| R3 | Assign and deactivate or suspend user or member | The assignment is rejected, or committed before the deactivation |
| R4 | Assign and archive project | No assignment added after archiving |
| R5 | Reopen task and remove member | No open work for a removed member |
| R6 | Create or move task and archive status | No live task in an archived status |
| R7 | Two edits each removing one of two Completed statuses | One fails |
| R8 | Two Owners each removing the other | One fails |

Deadlocks count as acceptable only if the retried transaction preserves the invariant.

### 9.6 Proving the checks work

M1: in a throwaway database, disable one policy, drop one trigger and add one stray grant; the suite must fail each time. M2: migrations apply to an empty database and a second deploy changes nothing. M3: Prisma validate and diff run as extra signals. All run in CI.

## 10. Open items

| # | Question | Proposed default |
|---|---|---|
| D1 | How is a soft-deleted workspace purged, given restricted deletes and append-only rows? | Decide before Phase 4; no purge until then |
| D2 | Account erasure leaves names inside activity, audit and snapshot JSON. What is scrubbed? | Decide before Phase 3; store IDs, not names |
| D3 | Name and body length limits in 7.2 | As written |
| D4 | Should RLS also verify membership of `app.user_id`? | No: costs a lookup per policy and trusts the same setting |
| D5 | RLS on identity tables | No in v1; recorded risk |
| D6 | Managed database hosting may forbid `BYPASSRLS` | VPS is the target; revisit if hosting changes |
