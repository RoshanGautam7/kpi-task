import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { APPEND_ONLY, CHECKS, IMMUTABLE, OTHER_CHECKS, UPDATED_AT } from './helpers/expected.js';
import { accepts, connectAdmin, connectRestricted, rejects, rollback } from './helpers/db.js';
import { createTenant } from './helpers/fixtures.js';

let admin;
let app;
let a;
let b;

beforeAll(async () => {
  admin = await connectAdmin();
  app = await connectRestricted();
  a = await createTenant(admin, 'alpha');
  b = await createTenant(admin, 'beta');
});
afterAll(async () => {
  await Promise.all([admin?.end(), app?.end()]);
});

// Most cases run as the application would.
const ok = (statements) => accepts(app, statements, a.context);
const no = (statements, reason) => rejects(app, statements, reason, a.context);

const addMember = (projectId, memberId, roleId) => [
  `INSERT INTO project_members (workspace_id, project_id, workspace_member_id, role_id, added_by_member_id)
   VALUES ($1, $2, $3, $4, $5)`,
  [a.workspaceId, projectId, memberId, roleId, a.ownerMember.id],
];
const assign = (taskId, pmId, projectId = a.project.id) => [
  `INSERT INTO task_assignees (workspace_id, project_id, task_id, project_member_id, assigned_by_member_id)
   VALUES ($1, $2, $3, $4, $5)`,
  [a.workspaceId, projectId, taskId, pmId, a.ownerMember.id],
];
const setStatus = (taskId, status, extra = '') => [
  `UPDATE tasks SET status_id = $2, status_category = $3,
     completed_at = CASE WHEN $3::"TaskStatusCategory" = 'COMPLETED' THEN now() END ${extra}
   WHERE id = $1`,
  [taskId, status.id, status.category],
];
const removePm = (id) => [
  "UPDATE project_members SET status = 'REMOVED', removed_at = now() WHERE id = $1",
  [id],
];
const unassign = (id) => ['UPDATE task_assignees SET removed_at = now() WHERE id = $1', [id]];
const markDone = (id) => [
  "UPDATE task_assignees SET status = 'DONE', completed_at = now() WHERE id = $1",
  [id],
];
const setMember = (id, status) => [
  `UPDATE workspace_members SET status = $2::"MemberStatus",
     removed_at = CASE WHEN $2 = 'REMOVED' THEN now() END WHERE id = $1`,
  [id, status],
];

describe('composite keys', () => {
  it('rejects links across workspaces and projects', async () => {
    await no(
      [addMember(a.project.id, b.ownerMember.id, a.roles.contributor)],
      /MEMBER_NOT_ACTIVE|23503/,
    );
    await no([setStatus(a.task.id, a.second.status.started)], /STATUS_ARCHIVED|23503/);
    await no([assign(a.task.id, a.secondPm.id)], /ASSIGNEE_NOT_ACTIVE|23503/);
    await no(
      [
        [
          `INSERT INTO task_dependencies (workspace_id, project_id, task_id, depends_on_task_id, created_by_member_id)
         VALUES ($1, $2, $3, $4, $5)`,
          [a.workspaceId, a.project.id, a.task.id, b.task.id, a.ownerMember.id],
        ],
      ],
      /23503/,
    );
  });
});

describe('roles (G1, G2)', () => {
  it('keeps roles in their workspace and scope', async () => {
    const give = (roleId) => [
      'UPDATE project_members SET role_id = $2 WHERE id = $1',
      [a.workerPm.id, roleId],
    ];
    await ok([give(a.customRoleId)]);
    await no([give(b.customRoleId)], /ROLE_NOT_ALLOWED/);
    await no([give(a.roles.owner)], /ROLE_NOT_ALLOWED/);
    for (const [roleId, valid] of [
      [a.roles.member, true],
      [b.customRoleId, false],
      [a.roles.manager, false],
    ]) {
      const grant = [
        'INSERT INTO workspace_member_roles (workspace_id, workspace_member_id, role_id) VALUES ($1, $2, $3)',
        [a.workspaceId, a.spareMember.id, roleId],
      ];
      const invite = [
        `INSERT INTO workspace_invitations (workspace_id, email, role_id, token_hash, invited_by_member_id, expires_at)
         VALUES ($1, 'new@fixture.test', $2, $3, $4, now())`,
        [a.workspaceId, roleId, randomUUID(), a.ownerMember.id],
      ];
      for (const statement of [grant, invite]) {
        await (valid ? ok([statement]) : no([statement], /ROLE_NOT_ALLOWED/));
      }
    }
  });

  it('keeps project roles to project permissions', async () => {
    const add = (key) => [
      'INSERT INTO role_permissions (role_id, permission_id) SELECT $1, id FROM permissions WHERE key = $2',
      [a.customRoleId, key],
    ];
    await ok([add('task.create')]);
    await no([add('workspace.delete')], /PERMISSION_SCOPE_MISMATCH/);
  });

  it('marks only roles without a workspace as system roles', async () => {
    await rejects(
      admin,
      [
        ['UPDATE roles SET name = name WHERE id = $1', [a.customRoleId]],
        [
          "INSERT INTO roles (workspace_id, scope, key, name, is_system) VALUES ($1, 'PROJECT', 'z', 'z', true)",
          [a.workspaceId],
        ],
      ],
      /ck_role_system/,
    );
  });
});

describe('membership (G3, G4)', () => {
  it('adds only active workspace members to projects', async () => {
    const add = addMember(a.project.id, a.spareMember.id, a.roles.contributor);
    await ok([add]);
    await no([setMember(a.spareMember.id, 'SUSPENDED'), add], /MEMBER_NOT_ACTIVE/);
    await no([setMember(a.spareMember.id, 'REMOVED'), add], /MEMBER_NOT_ACTIVE/);
  });

  it('removes a workspace member only after their projects', async () => {
    await ok([setMember(a.spareMember.id, 'REMOVED')]);
    await no([setMember(a.workerMember.id, 'REMOVED')], /MEMBER_HAS_ACTIVE_PROJECTS/);
    await ok([
      unassign(a.assignment.id),
      removePm(a.workerPm.id),
      setMember(a.workerMember.id, 'REMOVED'),
    ]);
  });

  it('removes a project member only without open work', async () => {
    await no([removePm(a.workerPm.id)], /MEMBER_HAS_OPEN_ASSIGNMENTS/);
    await ok([markDone(a.assignment.id), removePm(a.workerPm.id)]);
  });
});

describe('assignments (G5, G6)', () => {
  const task = () => a.otherTask.id;

  it('accepts an active member', async () => {
    await ok([assign(task(), a.workerPm.id)]);
  });

  it('refuses inactive members, users and unassignable tasks', async () => {
    const add = assign(task(), a.workerPm.id);
    await no([setMember(a.workerMember.id, 'SUSPENDED'), add], /ASSIGNEE_NOT_ACTIVE_MEMBER/);
    await no(
      [markDone(a.assignment.id), removePm(a.workerPm.id), add],
      /ASSIGNEE_NOT_ACTIVE_MEMBER/,
    );
    await no(
      [["UPDATE users SET status = 'DEACTIVATED' WHERE id = $1", [a.worker.id]], add],
      /ASSIGNEE_NOT_ACTIVE_MEMBER/,
    );
    await no(
      [['UPDATE projects SET archived_at = now() WHERE id = $1', [a.project.id]], add],
      /TASK_NOT_ASSIGNABLE/,
    );
    await no(
      [['UPDATE tasks SET deleted_at = now() WHERE id = $1', [task()]], add],
      /TASK_NOT_ASSIGNABLE/,
    );
  });

  it('lets a suspended member be marked done but not reopened', async () => {
    const suspend = setMember(a.workerMember.id, 'SUSPENDED');
    await ok([suspend, markDone(a.assignment.id)]);
    await no(
      [
        markDone(a.assignment.id),
        suspend,
        [
          "UPDATE task_assignees SET status = 'PENDING', completed_at = NULL WHERE id = $1",
          [a.assignment.id],
        ],
      ],
      /ASSIGNEE_NOT_ACTIVE_MEMBER/,
    );
  });

  it('allows unassigning in an archived project', async () => {
    await ok([
      ['UPDATE projects SET archived_at = now() WHERE id = $1', [a.project.id]],
      unassign(a.assignment.id),
    ]);
  });

  it('never reopens a closed assignment, finished or not', async () => {
    const reopen = ['UPDATE task_assignees SET removed_at = NULL WHERE id = $1', [a.assignment.id]];
    await no([unassign(a.assignment.id), reopen], /ASSIGNMENT_CLOSED/);
    await no(
      [markDone(a.assignment.id), unassign(a.assignment.id), removePm(a.workerPm.id), reopen],
      /ASSIGNMENT_CLOSED/,
    );
  });

  it('never repoints an assignment', async () => {
    await no(
      [['UPDATE task_assignees SET task_id = $2 WHERE id = $1', [a.assignment.id, task()]]],
      /IMMUTABLE_COLUMN task_assignees.task_id/,
    );
  });
});

describe('tasks and workflow (G7, G9–G14)', () => {
  const status = () => a.project.status;

  it('reopens only when no open work belongs to a former member', async () => {
    const complete = setStatus(a.task.id, status().done);
    const reopen = setStatus(a.task.id, status().started);
    await ok([complete, reopen]);
    await no([complete, removePm(a.workerPm.id), reopen], /TASK_HAS_FORMER_ASSIGNEES/);
    await ok([complete, unassign(a.assignment.id), removePm(a.workerPm.id), reopen]);
  });

  const archive = (id) => [
    'UPDATE workflow_statuses SET archived_at = now(), is_default = false WHERE id = $1',
    [id],
  ];

  it('keeps tasks out of archived statuses', async () => {
    await ok([archive(status().blocked.id)]);
    await no(
      [archive(status().blocked.id), setStatus(a.task.id, status().blocked)],
      /STATUS_ARCHIVED/,
    );
    await no(
      [setStatus(a.task.id, status().blocked), archive(status().blocked.id)],
      /STATUS_IN_USE/,
    );
  });

  it('keeps a default, a Completed and a Cancelled status', async () => {
    await no(
      [['UPDATE workflow_statuses SET is_default = false WHERE id = $1', [status().todo.id]]],
      /WORKFLOW_INVALID/,
    );
    await no([archive(status().done.id)], /WORKFLOW_INVALID/);
    await no([archive(status().cancelled.id)], /WORKFLOW_INVALID/);
  });

  it('requires a workflow for every project', async () => {
    await no(
      [
        [
          "INSERT INTO projects (workspace_id, name, created_by_member_id) VALUES ($1, 'empty', $2)",
          [a.workspaceId, a.ownerMember.id],
        ],
      ],
      /WORKFLOW_INVALID/,
    );
  });

  it('limits a project to twenty live statuses', async () => {
    const add = (count) => [
      `INSERT INTO workflow_statuses (workspace_id, project_id, name, category, color, position)
       SELECT $1, $2, 'extra ' || n, 'STARTED', 'BLUE', n FROM generate_series(1, ${count}) n`,
      [a.workspaceId, a.project.id],
    ];
    await ok([add(13)]);
    await no([add(14)], /WORKFLOW_INVALID/);
  });

  it('never changes a status category, so tasks cannot be rewritten', async () => {
    for (const id of [status().todo.id, status().blocked.id]) {
      await no(
        [["UPDATE workflow_statuses SET category = 'BACKLOG' WHERE id = $1", [id]]],
        /IMMUTABLE_COLUMN workflow_statuses.category/,
      );
    }
  });

  it('restricts transitions', async () => {
    const link = (from, to) => [
      `INSERT INTO workflow_transitions (workspace_id, project_id, from_status_id, to_status_id)
       VALUES ($1, $2, $3, $4)`,
      [a.workspaceId, a.project.id, from.id, to.id],
    ];
    await ok([link(status().done, status().started)]);
    await no([link(status().done, status().blocked)], /TRANSITION_NOT_ALLOWED/);
    await no(
      [archive(status().blocked.id), link(status().todo, status().blocked)],
      /STATUS_ARCHIVED/,
    );
  });

  it('rejects history that contradicts its status', async () => {
    const record = (category) => [
      `INSERT INTO task_status_history (workspace_id, project_id, task_id, to_status_id,
         to_status_name, to_category, changed_by_member_id) VALUES ($1, $2, $3, $4, 'x', $5, $6)`,
      [a.workspaceId, a.project.id, a.task.id, status().todo.id, category, a.ownerMember.id],
    ];
    await ok([record('UNSTARTED')]);
    await no([record('COMPLETED')], /23503/);
  });
});

describe('owners (G8)', () => {
  const dropRole = (memberId) => [
    'DELETE FROM workspace_member_roles WHERE workspace_member_id = $1',
    [memberId],
  ];

  it('never leaves a workspace without an active Owner', async () => {
    await no([dropRole(a.ownerMember.id)], /LAST_OWNER/);
    await no([setMember(a.ownerMember.id, 'SUSPENDED')], /LAST_OWNER/);
    await ok([
      [
        'INSERT INTO workspace_member_roles (workspace_id, workspace_member_id, role_id) VALUES ($1, $2, $3)',
        [a.workspaceId, a.spareMember.id, a.roles.owner],
      ],
      dropRole(a.ownerMember.id),
    ]);
  });

  it('requires an Owner when a workspace is created', async () => {
    const id = randomUUID();
    await rejects(
      app,
      [['INSERT INTO workspaces (id, name, slug) VALUES ($1, $2, $3)', [id, 'n', id]]],
      /LAST_OWNER/,
      { userId: a.owner.id, workspaceId: id },
    );
  });
});

describe('deletion, privileges and reviews (G15, G17, G18)', () => {
  it('uncategorises personal tasks when a category is deleted', async () => {
    await rollback(app, a.context, async () => {
      await app.query('DELETE FROM personal_task_categories WHERE id = $1', [a.category.id]);
      for (const [table, id] of [
        ['personal_tasks', a.personal.id],
        ['personal_task_recurrences', a.recurrence.id],
      ]) {
        const { rows } = await app.query(`SELECT category_id FROM ${table} WHERE id = $1`, [id]);
        expect(rows).toEqual([{ category_id: null }]);
      }
    });
  });

  it("refuses another user's category", async () => {
    await no(
      [
        [
          'UPDATE personal_tasks SET category_id = $2 WHERE id = $1',
          [a.personal.id, b.category.id],
        ],
      ],
      /23503/,
    );
  });

  it('never deletes a user, even as the migration role', async () => {
    await rejects(
      admin,
      [
        [
          "INSERT INTO users (id, email, password_hash, full_name) VALUES ($1, 'gone@fixture.test', 'x', 'g')",
          [a.task.id],
        ],
        ['DELETE FROM users WHERE id = $1', [a.task.id]],
      ],
      /OPERATION_NOT_ALLOWED/,
    );
  });

  it('reserves the platform admin flag for the operator', async () => {
    const promote = ['UPDATE users SET is_platform_admin = true WHERE id = $1', [a.owner.id]];
    await no([promote], /PLATFORM_ADMIN_PROTECTED/);
    await no(
      [
        [
          "INSERT INTO users (email, password_hash, full_name, is_platform_admin) VALUES ('x@fixture.test', 'x', 'x', true)",
        ],
      ],
      /PLATFORM_ADMIN_PROTECTED/,
    );
    await accepts(admin, [promote]);
  });

  const publish = (extra = '') => [
    `UPDATE performance_reviews SET status = 'PUBLISHED', published_at = now(),
       published_by_member_id = $2 ${extra} WHERE id = $1`,
    [a.review.id, a.ownerMember.id],
  ];

  it('publishes only complete reviews and keeps them published', async () => {
    await no([publish()], /ck_review_published/);
    const complete = publish(", metrics_snapshot = '{}'");
    await ok([complete]);
    for (const change of [
      "status = 'DRAFT', published_at = NULL, published_by_member_id = NULL",
      'deleted_at = now()',
    ]) {
      await no(
        [complete, [`UPDATE performance_reviews SET ${change} WHERE id = $1`, [a.review.id]]],
        /REVIEW_PUBLISHED/,
      );
    }
  });

  it('purges audit rows only past retention', async () => {
    await accepts(admin, 'SET LOCAL ROLE wf_definer');
    await rejects(admin, 'SELECT purge_audit_logs(now())', /RETENTION_VIOLATION|42501/);
  });
});

describe('immutable columns (G19)', () => {
  const changed = {
    uuid: () => 'gen_random_uuid()',
    text: (c) => `coalesce(${c}, '') || 'x'`,
    boolean: (c) => `NOT ${c}`,
    smallint: (c) => `${c} + 1`,
    integer: (c) => `${c} + 1`,
    date: (c) => `coalesce(${c}, current_date) + 1`,
    'timestamp with time zone': (c) => `coalesce(${c}, now()) + interval '1 day'`,
  };

  it.each(Object.entries(IMMUTABLE))('%s', async (table, columns) => {
    for (const column of columns) {
      const { rows } = await admin.query(
        `SELECT data_type, udt_name FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = $1 AND column_name = $2`,
        [table, column],
      );
      const [{ data_type: type, udt_name: udt }] = rows;
      const value =
        type === 'USER-DEFINED'
          ? `(SELECT v FROM unnest(enum_range(NULL::"${udt}")) v WHERE v IS DISTINCT FROM ${column} LIMIT 1)`
          : changed[type](column);
      // The admin connection bypasses RLS: the trigger must still refuse.
      await rejects(
        admin,
        `UPDATE ${table} SET ${column} = ${value}`,
        new RegExp(`IMMUTABLE_COLUMN ${table}.${column}`),
      );
    }
  });

  it.each(APPEND_ONLY)('%s is append-only for every role', async (table) => {
    await rejects(admin, `UPDATE ${table} SET id = id`, /OPERATION_NOT_ALLOWED/);
  });

  it('cannot move a tenant', async () => {
    await rejects(
      admin,
      [
        [
          'UPDATE workspace_members SET workspace_id = $2 WHERE id = $1',
          [a.spareMember.id, b.workspaceId],
        ],
      ],
      /IMMUTABLE_COLUMN/,
    );
  });
});

describe('check constraints (G13, G15, G16)', () => {
  it.each(Object.entries(CHECKS))('%s', async (name, [table, change]) => {
    // Each constraint is proven by a violating write. Fixtures are the accepted case.
    // Only this file's own untouched rows: other files commit changes to the same database.
    const [where, value] = {
      users: ['id = $1', a.owner.id],
      workspaces: ['id = $1', a.workspaceId],
      personal_tasks: ['user_id = $1', a.owner.id],
      personal_task_categories: ['user_id = $1', a.owner.id],
      personal_task_recurrences: ['user_id = $1', a.owner.id],
    }[table] ?? ['workspace_id = $1', a.workspaceId];
    await rejects(
      admin,
      [[`UPDATE ${table} SET ${change} WHERE ${where}`, [value]]],
      new RegExp(name),
    );
  });
});

describe('constraints that only an insert can violate', () => {
  const copy = (table, where, changes) => async () => {
    const { rows } = await admin.query(`SELECT * FROM ${table} WHERE ${where[0]} LIMIT 1`, [
      where[1],
    ]);
    const row = { ...rows[0], ...changes(rows[0]) };
    return [`INSERT INTO ${table} SELECT * FROM jsonb_populate_record(NULL::${table}, $1)`, [row]];
  };
  const own = () => ['workspace_id = $1', a.workspaceId];
  const cases = {
    ck_invite_email: () =>
      copy('workspace_invitations', own(), () => ({
        id: randomUUID(),
        token_hash: randomUUID(),
        email: 'UP@fixture.test',
      })),
    ck_role_system: () =>
      copy('roles', own(), () => ({ id: randomUUID(), key: 'k2', is_system: true })),
    ck_transition_distinct: () =>
      copy('workflow_transitions', own(), (r) => ({
        id: randomUUID(),
        to_status_id: r.from_status_id,
      })),
    ck_no_self: () => copy('task_dependencies', own(), (r) => ({ depends_on_task_id: r.task_id })),
    ck_rating: () =>
      copy('task_quality_ratings', own(), () => ({
        id: randomUUID(),
        rating: 6,
        superseded_at: new Date(),
      })),
    ck_task_needs_project: () =>
      copy('activity_logs', own(), () => ({
        id: randomUUID(),
        task_id: a.task.id,
        project_id: null,
      })),
    ck_weights: () =>
      copy('performance_weight_configs', own(), () => ({
        id: randomUUID(),
        version: 2,
        quality: 99,
      })),
    ck_config_version: () =>
      copy('performance_weight_configs', own(), () => ({ id: randomUUID(), version: 0 })),
    ck_period: () =>
      copy('performance_reviews', own(), () => ({
        id: randomUUID(),
        period_start: '2026-03-01',
        period_end: '2026-02-01',
      })),
    ck_no_self_review: () =>
      copy('performance_reviews', own(), (r) => ({
        id: randomUUID(),
        period_start: '2026-04-01',
        period_end: '2026-04-30',
        evaluator_member_id: r.reviewee_member_id,
      })),
    ck_history_from: () =>
      copy('task_status_history', own(), () => ({ id: randomUUID(), from_status_name: 'half' })),
    ck_job_attempts: () =>
      copy('job_runs', ['attempts >= $1', 0], () => ({
        id: randomUUID(),
        run_key: randomUUID(),
        attempts: 0,
      })),
  };

  it('covers every remaining constraint', () => {
    expect(Object.keys(cases).sort()).toEqual([...OTHER_CHECKS].sort());
  });

  it.each(Object.keys(cases))('%s', async (name) => {
    const statement = await cases[name]()();
    await rejects(admin, [statement], new RegExp(name));
  });
});

describe('updated_at and ids', () => {
  it.each(UPDATED_AT)('%s sets updated_at itself', async (table) => {
    await rollback(admin, null, async () => {
      const key = table === 'notification_preferences' ? 'user_id' : 'id';
      const { rows } = await admin.query(
        `UPDATE ${table} SET updated_at = '2000-01-01'
          WHERE ${key} = (SELECT ${key} FROM ${table} LIMIT 1) RETURNING abs(extract(epoch FROM updated_at - now())) < 0.01 AS ok`,
      );
      expect(rows[0].ok).toBe(true);
    });
  });

  it('fills the id and timestamp of a raw insert', async () => {
    await rollback(app, a.context, async () => {
      const { rows } = await app.query(
        `INSERT INTO personal_tasks (user_id, title, updated_at) VALUES ($1, 'raw', '2000-01-01')
         RETURNING id, abs(extract(epoch FROM updated_at - now())) < 0.01 AS fresh`,
        [a.owner.id],
      );
      expect(rows[0]).toMatchObject({ id: expect.any(String), fresh: true });
    });
  });
});
