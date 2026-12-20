-- Security and integrity controls. Design: docs/DATABASE_SECURITY.md.
-- Requires the roles created by backend/database/roles.sql.

DO $$
BEGIN
  IF (SELECT count(*) FROM pg_roles WHERE rolname IN ('wf_migrator','wf_app','wf_worker','wf_definer')) <> 4 THEN
    RAISE EXCEPTION 'Database roles are missing. Run the role bootstrap first (npm run db:setup).';
  END IF;
  EXECUTE format('REVOKE ALL ON DATABASE %I FROM PUBLIC', current_database());
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO wf_app, wf_worker', current_database());
END $$;

REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO wf_app, wf_worker, wf_definer;
ALTER DEFAULT PRIVILEGES FOR ROLE wf_migrator REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
-- Prisma creates its bookkeeping table before this runs; it stays private.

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

CREATE TRIGGER trg_10_immutable BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION forbid_column_change('id', 'created_at');
CREATE TRIGGER trg_10_immutable BEFORE UPDATE ON workspaces
  FOR EACH ROW EXECUTE FUNCTION forbid_column_change('id', 'created_at');
CREATE TRIGGER trg_10_immutable BEFORE UPDATE ON workspace_members
  FOR EACH ROW EXECUTE FUNCTION forbid_column_change('id', 'workspace_id', 'user_id');
CREATE TRIGGER trg_10_immutable BEFORE UPDATE ON workspace_invitations
  FOR EACH ROW EXECUTE FUNCTION forbid_column_change('id', 'workspace_id', 'email', 'invited_by_member_id');
CREATE TRIGGER trg_10_immutable BEFORE UPDATE ON roles
  FOR EACH ROW EXECUTE FUNCTION forbid_column_change('id', 'workspace_id', 'scope', 'key', 'is_system');
CREATE TRIGGER trg_10_immutable BEFORE UPDATE ON permissions
  FOR EACH ROW EXECUTE FUNCTION forbid_column_change('id', 'key', 'scope');
CREATE TRIGGER trg_10_immutable BEFORE UPDATE ON role_permissions
  FOR EACH ROW EXECUTE FUNCTION forbid_column_change('role_id', 'permission_id');
CREATE TRIGGER trg_10_immutable BEFORE UPDATE ON workspace_member_roles
  FOR EACH ROW EXECUTE FUNCTION forbid_column_change('workspace_id', 'workspace_member_id', 'role_id');
CREATE TRIGGER trg_10_immutable BEFORE UPDATE ON projects
  FOR EACH ROW EXECUTE FUNCTION forbid_column_change('id', 'workspace_id', 'created_by_member_id');
CREATE TRIGGER trg_10_immutable BEFORE UPDATE ON project_members
  FOR EACH ROW EXECUTE FUNCTION forbid_column_change('id', 'workspace_id', 'project_id', 'workspace_member_id');
CREATE TRIGGER trg_10_immutable BEFORE UPDATE ON workflow_statuses
  FOR EACH ROW EXECUTE FUNCTION forbid_column_change('id', 'workspace_id', 'project_id', 'category');
CREATE TRIGGER trg_10_immutable BEFORE UPDATE ON workflow_transitions
  FOR EACH ROW EXECUTE FUNCTION forbid_column_change('id', 'workspace_id', 'project_id', 'from_status_id', 'to_status_id');
CREATE TRIGGER trg_10_immutable BEFORE UPDATE ON tasks
  FOR EACH ROW EXECUTE FUNCTION forbid_column_change('id', 'workspace_id', 'project_id', 'created_by_member_id');
CREATE TRIGGER trg_10_immutable BEFORE UPDATE ON task_assignees
  FOR EACH ROW EXECUTE FUNCTION forbid_column_change('id', 'workspace_id', 'project_id', 'task_id', 'project_member_id', 'assigned_by_member_id', 'assigned_at');
CREATE TRIGGER trg_10_immutable BEFORE UPDATE ON task_checklists
  FOR EACH ROW EXECUTE FUNCTION forbid_column_change('id', 'workspace_id', 'project_id', 'task_id');
CREATE TRIGGER trg_10_immutable BEFORE UPDATE ON task_attachments
  FOR EACH ROW EXECUTE FUNCTION forbid_column_change('id', 'workspace_id', 'project_id', 'task_id');
CREATE TRIGGER trg_10_immutable BEFORE UPDATE ON task_comments
  FOR EACH ROW EXECUTE FUNCTION forbid_column_change('id', 'workspace_id', 'project_id', 'task_id', 'author_member_id');
CREATE TRIGGER trg_10_immutable BEFORE UPDATE ON comment_mentions
  FOR EACH ROW EXECUTE FUNCTION forbid_column_change('workspace_id', 'project_id', 'comment_id', 'project_member_id');
CREATE TRIGGER trg_10_immutable BEFORE UPDATE ON task_labels
  FOR EACH ROW EXECUTE FUNCTION forbid_column_change('id', 'workspace_id', 'project_id');
CREATE TRIGGER trg_10_immutable BEFORE UPDATE ON task_label_assignments
  FOR EACH ROW EXECUTE FUNCTION forbid_column_change('workspace_id', 'project_id', 'task_id', 'label_id');
CREATE TRIGGER trg_10_immutable BEFORE UPDATE ON task_dependencies
  FOR EACH ROW EXECUTE FUNCTION forbid_column_change('workspace_id', 'project_id', 'task_id', 'depends_on_task_id');
CREATE TRIGGER trg_10_immutable BEFORE UPDATE ON task_quality_ratings
  FOR EACH ROW EXECUTE FUNCTION forbid_column_change('id', 'workspace_id', 'project_id', 'task_id', 'assignee_id', 'rating', 'rated_by_member_id');
CREATE TRIGGER trg_10_immutable BEFORE UPDATE ON performance_reviews
  FOR EACH ROW EXECUTE FUNCTION forbid_column_change('id', 'workspace_id', 'project_id', 'reviewee_member_id', 'evaluator_member_id', 'period_type', 'period_start', 'period_end');
CREATE TRIGGER trg_10_immutable BEFORE UPDATE ON performance_review_items
  FOR EACH ROW EXECUTE FUNCTION forbid_column_change('id', 'workspace_id', 'review_id', 'criterion');
CREATE TRIGGER trg_10_immutable BEFORE UPDATE ON personal_tasks
  FOR EACH ROW EXECUTE FUNCTION forbid_column_change('id', 'user_id');
CREATE TRIGGER trg_10_immutable BEFORE UPDATE ON personal_task_categories
  FOR EACH ROW EXECUTE FUNCTION forbid_column_change('id', 'user_id');
CREATE TRIGGER trg_10_immutable BEFORE UPDATE ON personal_task_recurrences
  FOR EACH ROW EXECUTE FUNCTION forbid_column_change('id', 'user_id');
CREATE TRIGGER trg_10_immutable BEFORE UPDATE ON notifications
  FOR EACH ROW EXECUTE FUNCTION forbid_column_change('id', 'user_id', 'workspace_id');
CREATE TRIGGER trg_10_immutable BEFORE UPDATE ON notification_preferences
  FOR EACH ROW EXECUTE FUNCTION forbid_column_change('user_id', 'type');
CREATE TRIGGER trg_10_immutable BEFORE UPDATE ON report_exports
  FOR EACH ROW EXECUTE FUNCTION forbid_column_change('id', 'workspace_id', 'requested_by_member_id');
CREATE TRIGGER trg_10_immutable BEFORE UPDATE ON outbox_events
  FOR EACH ROW EXECUTE FUNCTION forbid_column_change('id');
CREATE TRIGGER trg_10_immutable BEFORE UPDATE ON user_sessions
  FOR EACH ROW EXECUTE FUNCTION forbid_column_change('id');
CREATE TRIGGER trg_10_immutable BEFORE UPDATE ON refresh_tokens
  FOR EACH ROW EXECUTE FUNCTION forbid_column_change('id');
CREATE TRIGGER trg_10_immutable BEFORE UPDATE ON password_reset_tokens
  FOR EACH ROW EXECUTE FUNCTION forbid_column_change('id');
CREATE TRIGGER trg_10_immutable BEFORE UPDATE ON email_verification_tokens
  FOR EACH ROW EXECUTE FUNCTION forbid_column_change('id');
CREATE TRIGGER trg_10_immutable BEFORE UPDATE ON login_events
  FOR EACH ROW EXECUTE FUNCTION forbid_column_change('id');
CREATE TRIGGER trg_10_immutable BEFORE UPDATE ON job_runs
  FOR EACH ROW EXECUTE FUNCTION forbid_column_change('id');

GRANT SELECT, INSERT, UPDATE ON users TO wf_app;
GRANT SELECT ON users TO wf_worker;
GRANT SELECT, INSERT, UPDATE ON user_sessions TO wf_app;
GRANT SELECT, DELETE ON user_sessions TO wf_worker;
GRANT SELECT, INSERT, UPDATE ON password_reset_tokens TO wf_app;
GRANT SELECT, DELETE ON password_reset_tokens TO wf_worker;
GRANT SELECT, INSERT, UPDATE ON email_verification_tokens TO wf_app;
GRANT SELECT, DELETE ON email_verification_tokens TO wf_worker;
GRANT SELECT, INSERT, UPDATE ON refresh_tokens TO wf_app;
GRANT SELECT, DELETE ON refresh_tokens TO wf_worker;
GRANT SELECT, INSERT ON login_events TO wf_app;
GRANT SELECT, DELETE ON login_events TO wf_worker;
GRANT SELECT ON permissions TO wf_app;
GRANT SELECT ON permissions TO wf_worker;
GRANT SELECT, INSERT, UPDATE, DELETE ON roles TO wf_app;
GRANT SELECT ON roles TO wf_worker;
GRANT SELECT, INSERT, DELETE ON role_permissions TO wf_app;
GRANT SELECT ON role_permissions TO wf_worker;
GRANT SELECT, INSERT, UPDATE ON workspaces TO wf_app;
GRANT SELECT ON workspaces TO wf_worker;
GRANT SELECT, INSERT, UPDATE ON workspace_members TO wf_app;
GRANT SELECT ON workspace_members TO wf_worker;
GRANT SELECT, INSERT, UPDATE ON workspace_invitations TO wf_app;
GRANT SELECT, UPDATE ON workspace_invitations TO wf_worker;
GRANT SELECT, INSERT, DELETE ON workspace_member_roles TO wf_app;
GRANT SELECT ON workspace_member_roles TO wf_worker;
GRANT SELECT, INSERT, UPDATE ON projects TO wf_app;
GRANT SELECT ON projects TO wf_worker;
GRANT SELECT, INSERT, UPDATE ON project_members TO wf_app;
GRANT SELECT ON project_members TO wf_worker;
GRANT SELECT, INSERT, UPDATE ON tasks TO wf_app;
GRANT SELECT ON tasks TO wf_worker;
GRANT SELECT, INSERT, UPDATE ON task_assignees TO wf_app;
GRANT SELECT ON task_assignees TO wf_worker;
GRANT SELECT, INSERT, UPDATE ON workflow_statuses TO wf_app;
GRANT SELECT ON workflow_statuses TO wf_worker;
GRANT SELECT, INSERT, UPDATE, DELETE ON workflow_transitions TO wf_app;
GRANT SELECT ON workflow_transitions TO wf_worker;
GRANT SELECT, INSERT, UPDATE, DELETE ON task_checklists TO wf_app;
GRANT SELECT ON task_checklists TO wf_worker;
GRANT SELECT, INSERT, UPDATE, DELETE ON task_labels TO wf_app;
GRANT SELECT ON task_labels TO wf_worker;
GRANT SELECT, INSERT, UPDATE ON task_comments TO wf_app;
GRANT SELECT ON task_comments TO wf_worker;
GRANT SELECT, INSERT, UPDATE ON task_attachments TO wf_app;
GRANT SELECT, UPDATE, DELETE ON task_attachments TO wf_worker;
GRANT SELECT, INSERT, DELETE ON comment_mentions TO wf_app;
GRANT SELECT ON comment_mentions TO wf_worker;
GRANT SELECT, INSERT, DELETE ON task_label_assignments TO wf_app;
GRANT SELECT ON task_label_assignments TO wf_worker;
GRANT SELECT, INSERT, DELETE ON task_dependencies TO wf_app;
GRANT SELECT ON task_dependencies TO wf_worker;
GRANT SELECT, INSERT ON task_comment_revisions TO wf_app;
GRANT SELECT ON task_comment_revisions TO wf_worker;
GRANT SELECT, INSERT ON task_status_history TO wf_app;
GRANT SELECT ON task_status_history TO wf_worker;
GRANT SELECT, INSERT ON task_due_date_history TO wf_app;
GRANT SELECT ON task_due_date_history TO wf_worker;
GRANT SELECT, INSERT, UPDATE ON task_quality_ratings TO wf_app;
GRANT SELECT ON task_quality_ratings TO wf_worker;
GRANT SELECT, INSERT ON performance_weight_configs TO wf_app;
GRANT SELECT ON performance_weight_configs TO wf_worker;
GRANT SELECT, INSERT ON performance_review_responses TO wf_app;
GRANT SELECT ON performance_review_responses TO wf_worker;
GRANT SELECT, INSERT ON performance_review_revisions TO wf_app;
GRANT SELECT ON performance_review_revisions TO wf_worker;
GRANT SELECT, INSERT, UPDATE ON performance_reviews TO wf_app;
GRANT SELECT ON performance_reviews TO wf_worker;
GRANT SELECT, INSERT, UPDATE, DELETE ON performance_review_items TO wf_app;
GRANT SELECT ON performance_review_items TO wf_worker;
GRANT SELECT, INSERT, UPDATE, DELETE ON personal_tasks TO wf_app;
GRANT SELECT, INSERT, UPDATE ON personal_tasks TO wf_worker;
GRANT SELECT, INSERT, UPDATE, DELETE ON personal_task_categories TO wf_app;
GRANT SELECT ON personal_task_categories TO wf_worker;
GRANT SELECT, INSERT, UPDATE, DELETE ON personal_task_recurrences TO wf_app;
GRANT SELECT, UPDATE ON personal_task_recurrences TO wf_worker;
GRANT SELECT ON notifications TO wf_app;
GRANT UPDATE (read_at) ON notifications TO wf_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON notifications TO wf_worker;
GRANT SELECT, INSERT, UPDATE, DELETE ON notification_preferences TO wf_app;
GRANT SELECT ON notification_preferences TO wf_worker;
GRANT SELECT, INSERT ON activity_logs TO wf_app;
GRANT SELECT, INSERT ON activity_logs TO wf_worker;
GRANT SELECT, INSERT ON audit_logs TO wf_app;
GRANT SELECT, INSERT ON audit_logs TO wf_worker;
GRANT INSERT ON outbox_events TO wf_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON outbox_events TO wf_worker;
GRANT SELECT, INSERT, UPDATE, DELETE ON job_runs TO wf_worker;
GRANT SELECT, INSERT ON report_exports TO wf_app;
GRANT SELECT, UPDATE, DELETE ON report_exports TO wf_worker;
GRANT SELECT ON users, workspaces, workspace_members, workspace_member_roles, workspace_invitations, roles, permissions, projects, project_members, workflow_statuses, workflow_transitions, tasks, task_assignees, audit_logs TO wf_definer;
GRANT UPDATE ON users, workspaces, workspace_members, projects, project_members, workflow_statuses, tasks TO wf_definer;
GRANT DELETE ON audit_logs TO wf_definer;

-- Hand definer functions to wf_definer (grants above must come first).
GRANT CREATE ON SCHEMA public TO wf_definer;
ALTER FUNCTION find_invitation(text) OWNER TO wf_definer;
ALTER FUNCTION purge_audit_logs(timestamptz) OWNER TO wf_definer;
ALTER FUNCTION guard_assignment() OWNER TO wf_definer;
ALTER FUNCTION guard_project_member_active() OWNER TO wf_definer;
ALTER FUNCTION guard_project_member_removal() OWNER TO wf_definer;
ALTER FUNCTION guard_workspace_member_removal() OWNER TO wf_definer;
ALTER FUNCTION assert_workspace_owner() OWNER TO wf_definer;
ALTER FUNCTION guard_role_reference() OWNER TO wf_definer;
ALTER FUNCTION guard_permission_scope() OWNER TO wf_definer;
ALTER FUNCTION guard_task_status() OWNER TO wf_definer;
ALTER FUNCTION guard_task_reopen() OWNER TO wf_definer;
ALTER FUNCTION guard_status_archive() OWNER TO wf_definer;
ALTER FUNCTION assert_project_workflow() OWNER TO wf_definer;
ALTER FUNCTION guard_transition() OWNER TO wf_definer;
REVOKE CREATE ON SCHEMA public FROM wf_definer;
