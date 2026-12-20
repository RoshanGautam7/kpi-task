// One complete tenant with a row in every protected table. Committed through the
// admin connection; tests then act through the restricted one.
import { randomUUID } from 'node:crypto';

export async function insert(client, table, values) {
  const columns = Object.keys(values);
  const { rows } = await client.query(
    `INSERT INTO ${table} (${columns.map((c) => `"${c}"`).join(', ')})
     VALUES (${columns.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING *`,
    Object.values(values),
  );
  return rows[0];
}

export async function systemRole(client, scope, key) {
  const { rows } = await client.query(
    'SELECT id FROM roles WHERE workspace_id IS NULL AND scope = $1 AND key = $2',
    [scope, key],
  );
  return rows[0].id;
}

const DEFAULT_STATUSES = [
  ['backlog', 'Backlog', 'BACKLOG', 'SLATE'],
  ['todo', 'To Do', 'UNSTARTED', 'VIOLET'],
  ['started', 'In Progress', 'STARTED', 'BLUE'],
  ['review', 'In Review', 'REVIEW', 'AMBER'],
  ['blocked', 'Blocked', 'BLOCKED', 'RED'],
  ['done', 'Completed', 'COMPLETED', 'GREEN'],
  ['cancelled', 'Cancelled', 'CANCELLED', 'SLATE'],
];

async function user(db, name) {
  return insert(db, 'users', {
    email: `${name}-${randomUUID()}@fixture.test`,
    password_hash: 'x',
    full_name: name,
  });
}

async function project(db, w, owner, name) {
  const p = await insert(db, 'projects', {
    workspace_id: w,
    name,
    created_by_member_id: owner,
  });
  const status = {};
  for (const [position, [key, label, category, color]] of DEFAULT_STATUSES.entries()) {
    status[key] = await insert(db, 'workflow_statuses', {
      workspace_id: w,
      project_id: p.id,
      name: label,
      category,
      color,
      position,
      is_default: key === 'todo',
    });
  }
  return { id: p.id, status };
}

export async function createTenant(db, label = 't') {
  await db.query('BEGIN');
  try {
    const t = await build(db, label);
    await db.query('COMMIT');
    return t;
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  }
}

async function build(db, label) {
  const owner = await user(db, `${label} owner`);
  const worker = await user(db, `${label} worker`);
  const spare = await user(db, `${label} spare`);
  const later = new Date(Date.now() + 86_400_000);
  const session = await insert(db, 'user_sessions', { user_id: owner.id, expires_at: later });
  await insert(db, 'refresh_tokens', {
    session_id: session.id,
    token_hash: randomUUID(),
    expires_at: later,
  });
  await insert(db, 'password_reset_tokens', {
    user_id: owner.id,
    token_hash: randomUUID(),
    expires_at: later,
  });
  await insert(db, 'email_verification_tokens', {
    user_id: owner.id,
    email: owner.email,
    token_hash: randomUUID(),
    expires_at: later,
  });
  await insert(db, 'login_events', { user_id: owner.id, email_hash: 'h', outcome: 'SUCCESS' });
  await insert(db, 'job_runs', { job_name: 'j', run_key: randomUUID() });

  const ws = await insert(db, 'workspaces', { name: label, slug: `${label}-${randomUUID()}` });
  const w = ws.id;
  const member = async (u) => insert(db, 'workspace_members', { workspace_id: w, user_id: u.id });
  const ownerMember = await member(owner);
  const workerMember = await member(worker);
  const spareMember = await member(spare);
  const m = ownerMember.id;

  const roles = {
    owner: await systemRole(db, 'WORKSPACE', 'owner'),
    member: await systemRole(db, 'WORKSPACE', 'member'),
    manager: await systemRole(db, 'PROJECT', 'manager'),
    contributor: await systemRole(db, 'PROJECT', 'contributor'),
  };
  await insert(db, 'workspace_member_roles', {
    workspace_id: w,
    workspace_member_id: m,
    role_id: roles.owner,
  });
  const custom = await insert(db, 'roles', {
    workspace_id: w,
    scope: 'PROJECT',
    key: 'custom',
    name: 'Custom',
  });
  const permission = await db.query("SELECT id FROM permissions WHERE key = 'task.view'");
  await insert(db, 'role_permissions', {
    role_id: custom.id,
    permission_id: permission.rows[0].id,
  });
  const invitation = await insert(db, 'workspace_invitations', {
    workspace_id: w,
    email: `invitee-${randomUUID()}@fixture.test`,
    role_id: roles.member,
    token_hash: randomUUID(),
    invited_by_member_id: m,
    expires_at: new Date(Date.now() + 86_400_000),
  });

  const p = await project(db, w, m, `${label} project`);
  const second = await project(db, w, m, `${label} second`);
  const inProject = async (projectId, workspaceMemberId, roleId) =>
    insert(db, 'project_members', {
      workspace_id: w,
      project_id: projectId,
      workspace_member_id: workspaceMemberId,
      role_id: roleId,
      added_by_member_id: m,
    });
  const managerPm = await inProject(p.id, m, roles.manager);
  const workerPm = await inProject(p.id, workerMember.id, roles.contributor);
  const secondPm = await inProject(second.id, m, roles.manager);

  const scope = { workspace_id: w, project_id: p.id };
  const task = (title, statusRow, extra = {}) =>
    insert(db, 'tasks', {
      ...scope,
      title,
      status_id: statusRow.id,
      status_category: statusRow.category,
      created_by_member_id: m,
      ...extra,
    });
  const t1 = await task('one', p.status.todo);
  const t2 = await task('two', p.status.todo);
  await insert(db, 'workflow_transitions', {
    ...scope,
    from_status_id: p.status.todo.id,
    to_status_id: p.status.started.id,
  });
  const assignment = await insert(db, 'task_assignees', {
    ...scope,
    task_id: t1.id,
    project_member_id: workerPm.id,
    assigned_by_member_id: m,
  });
  const checklist = await insert(db, 'task_checklists', {
    ...scope,
    task_id: t1.id,
    title: 'item',
  });
  const comment = await insert(db, 'task_comments', {
    ...scope,
    task_id: t1.id,
    author_member_id: m,
    body: 'hello',
  });
  await insert(db, 'task_comment_revisions', {
    ...scope,
    comment_id: comment.id,
    previous_body: 'helo',
    edited_by_member_id: m,
  });
  await insert(db, 'comment_mentions', {
    ...scope,
    comment_id: comment.id,
    project_member_id: workerPm.id,
  });
  const attachment = await insert(db, 'task_attachments', {
    ...scope,
    task_id: t1.id,
    uploader_member_id: m,
    storage_key: randomUUID(),
    original_name: 'a.txt',
    mime_type: 'text/plain',
    size_bytes: 1,
    checksum_sha256: 'x',
  });
  const labelRow = await insert(db, 'task_labels', { ...scope, name: 'label', color: 'BLUE' });
  await insert(db, 'task_label_assignments', { ...scope, task_id: t1.id, label_id: labelRow.id });
  await insert(db, 'task_dependencies', {
    ...scope,
    task_id: t1.id,
    depends_on_task_id: t2.id,
    created_by_member_id: m,
  });
  await insert(db, 'task_status_history', {
    ...scope,
    task_id: t1.id,
    to_status_id: p.status.todo.id,
    to_status_name: 'To Do',
    to_category: 'UNSTARTED',
    changed_by_member_id: m,
  });
  await insert(db, 'task_due_date_history', { ...scope, task_id: t1.id, changed_by_member_id: m });
  const rating = await insert(db, 'task_quality_ratings', {
    ...scope,
    task_id: t1.id,
    assignee_id: assignment.id,
    rating: 4,
    rated_by_member_id: m,
  });

  const weights = await insert(db, 'performance_weight_configs', {
    workspace_id: w,
    version: 1,
    quality: 35,
    on_time: 25,
    completion: 20,
    collaboration: 10,
    manager_evaluation: 10,
    created_by_member_id: m,
  });
  const review = await insert(db, 'performance_reviews', {
    workspace_id: w,
    project_id: p.id,
    reviewee_member_id: workerMember.id,
    evaluator_member_id: m,
    weight_config_id: weights.id,
    period_type: 'MONTHLY',
    period_start: '2026-01-01',
    period_end: '2026-01-31',
    methodology_version: 'v1',
  });
  const inReview = { workspace_id: w, review_id: review.id };
  await insert(db, 'performance_review_items', {
    ...inReview,
    criterion: 'QUALITY',
    weight: 35,
    source: 'CALCULATED',
  });
  await insert(db, 'performance_review_responses', {
    ...inReview,
    author_member_id: m,
    body: 'ok',
  });
  await insert(db, 'performance_review_revisions', {
    ...inReview,
    revision_number: 1,
    snapshot: '{}',
    reason: 'r',
    edited_by_member_id: m,
  });
  await insert(db, 'activity_logs', {
    workspace_id: w,
    action: 'a',
    entity_type: 'e',
    entity_id: randomUUID(),
  });
  await insert(db, 'audit_logs', { workspace_id: w, actor_user_id: owner.id, action: 'a' });
  await insert(db, 'outbox_events', {
    workspace_id: w,
    topic: 't',
    payload: '{}',
    dedupe_key: randomUUID(),
  });
  await insert(db, 'report_exports', {
    workspace_id: w,
    requested_by_member_id: m,
    report_type: 'r',
    format: 'CSV',
  });

  const category = await insert(db, 'personal_task_categories', { user_id: owner.id, name: 'c' });
  const recurrence = await insert(db, 'personal_task_recurrences', {
    user_id: owner.id,
    category_id: category.id,
    title: 'r',
    frequency: 'DAILY',
    weekdays: [],
    timezone: 'UTC',
    starts_on: '2026-01-01',
  });
  const personal = await insert(db, 'personal_tasks', {
    user_id: owner.id,
    category_id: category.id,
    title: 'p',
  });
  await insert(db, 'notifications', {
    user_id: owner.id,
    type: 't',
    title: 't',
    dedupe_key: randomUUID(),
  });
  await insert(db, 'notification_preferences', { user_id: owner.id, type: 't' });

  return {
    workspaceId: w,
    owner,
    worker,
    spare,
    ownerMember,
    workerMember,
    spareMember,
    roles,
    customRoleId: custom.id,
    invitation,
    project: p,
    second,
    managerPm,
    workerPm,
    secondPm,
    task: t1,
    otherTask: t2,
    assignment,
    checklist,
    comment,
    attachment,
    label: labelRow,
    rating,
    weights,
    review,
    category,
    recurrence,
    personal,
    context: { userId: owner.id, workspaceId: w },
  };
}
