// Hand-written expectations, independent of the migrations and of Prisma.
// Change this file deliberately when the design changes (docs/DATABASE_SECURITY.md).
const words = (text) => text.trim().split(/\s+/);

export const WORKSPACE_STANDARD = words(`
  workspace_invitations workspace_member_roles projects project_members workflow_statuses
  workflow_transitions tasks task_assignees task_checklists task_comments task_comment_revisions
  comment_mentions task_attachments task_labels task_label_assignments task_dependencies
  task_status_history task_due_date_history task_quality_ratings performance_weight_configs
  performance_reviews performance_review_items performance_review_responses
  performance_review_revisions activity_logs report_exports`);
export const SPECIAL = words(
  'workspaces workspace_members roles role_permissions audit_logs outbox_events',
);
export const USER_TABLES = words(`personal_tasks personal_task_categories
  personal_task_recurrences notifications notification_preferences`);
export const GLOBAL_TABLES = words(`users user_sessions refresh_tokens password_reset_tokens
  email_verification_tokens login_events permissions job_runs`);

export const RLS_TABLES = [...WORKSPACE_STANDARD, ...SPECIAL, ...USER_TABLES];
export const ALL_TABLES = [...RLS_TABLES, ...GLOBAL_TABLES];
/** Tables with a workspace_id column. */
export const WORKSPACE_TABLES = [
  ...WORKSPACE_STANDARD,
  'workspace_members',
  'roles',
  'audit_logs',
  'outbox_events',
];

export const POLICIES = {
  ...Object.fromEntries(WORKSPACE_STANDARD.map((t) => [t, ['tenant:ALL']])),
  workspaces: ['ws_insert:INSERT', 'ws_read:SELECT', 'ws_update:UPDATE'],
  workspace_members: ['member_insert:INSERT', 'member_read:SELECT', 'member_update:UPDATE'],
  roles: ['role_delete:DELETE', 'role_insert:INSERT', 'role_read:SELECT', 'role_update:UPDATE'],
  role_permissions: ['rp_delete:DELETE', 'rp_insert:INSERT', 'rp_read:SELECT'],
  audit_logs: ['audit_insert:INSERT', 'audit_read:SELECT'],
  outbox_events: ['outbox_insert:INSERT'],
  personal_tasks: ['own:ALL'],
  personal_task_categories: ['own:ALL'],
  personal_task_recurrences: ['own:ALL'],
  notification_preferences: ['own:ALL'],
  notifications: ['own_read:SELECT', 'own_update:UPDATE'],
};

// S select, I insert, U update, D delete: table -> [wf_app, wf_worker]
const grant = (tables, app, worker) => words(tables).map((t) => [t, [app, worker]]);
export const GRANTS = Object.fromEntries([
  ...grant('users', 'SIU', 'S'),
  ...grant('user_sessions password_reset_tokens email_verification_tokens', 'SIU', 'SD'),
  ...grant('refresh_tokens', 'SIU', 'SD'),
  ...grant('login_events', 'SI', 'SD'),
  ...grant('permissions', 'S', 'S'),
  ...grant('roles', 'SIUD', 'S'),
  ...grant('role_permissions workspace_member_roles', 'SID', 'S'),
  ...grant('workspaces workspace_members', 'SIU', 'S'),
  ...grant('workspace_invitations', 'SIU', 'SU'),
  ...grant('projects project_members tasks task_assignees workflow_statuses', 'SIU', 'S'),
  ...grant('workflow_transitions task_checklists task_labels', 'SIUD', 'S'),
  ...grant('task_comments task_quality_ratings performance_reviews', 'SIU', 'S'),
  ...grant('task_attachments', 'SIU', 'SUD'),
  ...grant('comment_mentions task_label_assignments task_dependencies', 'SID', 'S'),
  ...grant('task_comment_revisions task_status_history task_due_date_history', 'SI', 'S'),
  ...grant(
    'performance_weight_configs performance_review_responses performance_review_revisions',
    'SI',
    'S',
  ),
  ...grant('performance_review_items', 'SIUD', 'S'),
  ...grant('personal_tasks', 'SIUD', 'SIU'),
  ...grant('personal_task_categories', 'SIUD', 'S'),
  ...grant('personal_task_recurrences', 'SIUD', 'SU'),
  // wf_app may also update notifications.read_at only (column grant).
  ...grant('notifications', 'S', 'SIUD'),
  ...grant('notification_preferences', 'SIUD', 'S'),
  ...grant('activity_logs audit_logs', 'SI', 'SI'),
  ...grant('outbox_events', 'I', 'SIUD'),
  ...grant('job_runs', '', 'SIUD'),
  ...grant('report_exports', 'SI', 'SUD'),
]);
export const COLUMN_GRANTS = ['wf_app notifications.read_at UPDATE'];

export const DEFINER_GRANTS = {
  ...Object.fromEntries(
    words('workspace_member_roles workspace_invitations roles permissions task_assignees').map(
      (t) => [t, 'S'],
    ),
  ),
  ...Object.fromEntries(
    words(
      'users workspaces workspace_members projects project_members workflow_statuses tasks',
    ).map((t) => [t, 'SU']),
  ),
  workflow_transitions: 'S',
  audit_logs: 'SD',
};

export const APPEND_ONLY = words(`activity_logs audit_logs task_status_history
  task_due_date_history task_comment_revisions performance_review_responses
  performance_review_revisions performance_weight_configs`);

const keys = (extra = '') => words(`id ${extra}`);
const scoped = (extra = '') => words(`workspace_id project_id ${extra}`);
export const IMMUTABLE = {
  users: keys('created_at'),
  user_sessions: keys(),
  refresh_tokens: keys(),
  password_reset_tokens: keys(),
  email_verification_tokens: keys(),
  login_events: keys(),
  job_runs: keys(),
  outbox_events: keys(),
  workspaces: keys('created_at'),
  workspace_members: keys('workspace_id user_id'),
  workspace_invitations: keys('workspace_id email invited_by_member_id'),
  roles: keys('workspace_id scope key is_system'),
  permissions: keys('key scope'),
  role_permissions: words('role_id permission_id'),
  workspace_member_roles: words('workspace_id workspace_member_id role_id'),
  projects: keys('workspace_id created_by_member_id'),
  project_members: keys('workspace_id project_id workspace_member_id'),
  workflow_statuses: [...keys(), ...scoped('category')],
  workflow_transitions: [...keys(), ...scoped('from_status_id to_status_id')],
  tasks: [...keys(), ...scoped('created_by_member_id')],
  task_assignees: [
    ...keys(),
    ...scoped('task_id project_member_id assigned_by_member_id assigned_at'),
  ],
  task_checklists: [...keys(), ...scoped('task_id')],
  task_attachments: [...keys(), ...scoped('task_id')],
  task_comments: [...keys(), ...scoped('task_id author_member_id')],
  comment_mentions: scoped('comment_id project_member_id'),
  task_labels: [...keys(), ...scoped()],
  task_label_assignments: scoped('task_id label_id'),
  task_dependencies: scoped('task_id depends_on_task_id'),
  task_quality_ratings: [...keys(), ...scoped('task_id assignee_id rating rated_by_member_id')],
  performance_reviews: [
    ...keys(),
    ...scoped('reviewee_member_id evaluator_member_id period_type period_start period_end'),
  ],
  performance_review_items: keys('workspace_id review_id criterion'),
  personal_tasks: keys('user_id'),
  personal_task_categories: keys('user_id'),
  personal_task_recurrences: keys('user_id'),
  notifications: keys('user_id workspace_id'),
  notification_preferences: words('user_id type'),
  report_exports: keys('workspace_id requested_by_member_id'),
};

export const UPDATED_AT = words(`users workspaces workspace_members roles projects project_members
  workflow_statuses tasks task_checklists personal_tasks personal_task_recurrences
  performance_reviews notification_preferences`);

// constraint -> [table, an assignment that violates it]
export const CHECKS = {
  ck_email_lower: ['users', "email = 'UPPER@fixture.test'"],
  ck_theme: ['users', "theme = 'neon'"],
  ck_full_name: ['users', "full_name = ' '"],
  ck_ws_name: ['workspaces', "name = ''"],
  ck_week_start: ['workspaces', 'week_starts_on = 8'],
  ck_role_name: ['roles', "name = ''"],
  ck_project_name: ['projects', "name = ''"],
  ck_project_dates: ['projects', "start_date = '2026-02-02', due_date = '2026-02-01'"],
  ck_project_completed: ['projects', "status = 'COMPLETED'"],
  ck_status_name: ['workflow_statuses', "name = ''"],
  ck_status_position: ['workflow_statuses', 'position = -1'],
  ck_wip: ['workflow_statuses', 'wip_limit = 0'],
  ck_default_status: ['workflow_statuses', 'is_default = true, archived_at = now()'],
  ck_task_title: ['tasks', "title = ''"],
  ck_task_dates: ['tasks', "start_date = '2026-02-02', due_date = '2026-02-01'"],
  ck_task_hours: ['tasks', 'estimated_hours = -1'],
  ck_task_completed: ['tasks', 'completed_at = now()'],
  ck_task_completer: ['tasks', 'completed_by_member_id = created_by_member_id'],
  ck_assignee_done: ['task_assignees', "status = 'DONE'"],
  ck_assignee_remover: ['task_assignees', 'removed_by_member_id = assigned_by_member_id'],
  ck_weight: ['task_assignees', 'contribution_weight = 2'],
  ck_item_title: ['task_checklists', "title = ''"],
  ck_item_completer: [
    'task_checklists',
    '(completed_by_member_id) = (SELECT id FROM workspace_members m WHERE m.workspace_id = task_checklists.workspace_id LIMIT 1)',
  ],
  ck_label_name: ['task_labels', "name = ''"],
  ck_comment_body: ['task_comments', "body = ''"],
  ck_size: ['task_attachments', 'size_bytes = 0'],
  ck_wm_removed: ['workspace_members', 'removed_at = now()'],
  ck_pm_removed: ['project_members', 'removed_at = now()'],
  ck_review_published: ['performance_reviews', 'published_at = now()'],
  ck_overall: ['performance_reviews', 'overall_score = 101'],
  ck_item_values: ['performance_review_items', 'score = 101'],
  ck_personal_title: ['personal_tasks', "title = ''"],
  ck_personal_completed: ['personal_tasks', "status = 'COMPLETED'"],
  ck_category_name: ['personal_task_categories', "name = ''"],
  ck_recurrence_title: ['personal_task_recurrences', "title = ''"],
  ck_recurrence: ['personal_task_recurrences', '"interval" = 0'],
  ck_outbox_attempts: ['outbox_events', 'attempts = -1'],
};

// Constraints an UPDATE cannot violate on its own, because immutable columns or
// triggers fire first. Presence and definition are covered by the catalogue snapshot.
export const OTHER_CHECKS = words(`ck_invite_email ck_role_system ck_transition_distinct ck_no_self
  ck_rating ck_task_needs_project ck_weights ck_no_self_review ck_history_from ck_config_version
  ck_job_attempts ck_period`);

export const TRIGGERS = [
  ...Object.keys(IMMUTABLE).map((t) => `${t}.trg_10_immutable`),
  ...APPEND_ONLY.map((t) => `${t}.trg_10_append_only`),
  ...UPDATED_AT.map((t) => `${t}.trg_90_updated_at`),
  ...words(`
    users.trg_10_no_delete users.trg_10_platform_admin
    task_assignees.trg_20_assignment
    project_members.trg_20_pm_active project_members.trg_21_pm_removal project_members.trg_20_role
    workspace_members.trg_20_wm_removal workspace_members.trg_owner_member
    workspaces.trg_owner_ws
    workspace_member_roles.trg_owner_role workspace_member_roles.trg_20_role
    workspace_invitations.trg_20_role role_permissions.trg_20_scope
    tasks.trg_20_status tasks.trg_21_reopen
    workflow_statuses.trg_20_archive workflow_statuses.trg_workflow_status
    projects.trg_workflow_project workflow_transitions.trg_20_transition
    personal_task_categories.trg_20_uncategorise performance_reviews.trg_20_published`),
].sort();

export const DEFINER_FUNCTIONS = words(`assert_project_workflow assert_workspace_owner
  find_invitation guard_assignment guard_permission_scope guard_project_member_active
  guard_project_member_removal guard_role_reference guard_status_archive guard_task_reopen
  guard_task_status guard_transition guard_workspace_member_removal purge_audit_logs`);
export const INVOKER_FUNCTIONS = words(`app_user_id app_workspace_id forbid_column_change
  forbid_operation guard_platform_admin guard_published_review set_updated_at
  uncategorise_before_delete`);
export const FUNCTION_GRANTS = [
  'wf_app app_user_id',
  'wf_app app_workspace_id',
  'wf_app find_invitation',
  'wf_worker purge_audit_logs',
];

export const ROLE_ATTRIBUTES = {
  // login, superuser, bypassrls, createrole, replication
  wf_app: [true, false, false, false, false],
  wf_definer: [false, false, true, false, false],
  wf_migrator: [true, false, true, false, false],
  wf_test: [true, false, false, false, false],
  wf_worker: [true, false, true, false, false],
};
export const MEMBERSHIPS = ['wf_migrator in wf_definer', 'wf_test in wf_app'];
