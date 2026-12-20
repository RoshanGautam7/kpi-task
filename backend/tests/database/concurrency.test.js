// Each race uses two real connections, in both orders. The first holds its
// transaction open while the second runs, so the second must wait and re-check.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connectAdmin, connectRestricted, setContext } from './helpers/db.js';
import { createTenant, insert } from './helpers/fixtures.js';

let admin;
let first;
let second;

beforeAll(async () => {
  admin = await connectAdmin();
  first = await connectRestricted();
  second = await connectRestricted();
});
afterAll(async () => {
  await Promise.all([admin?.end(), first?.end(), second?.end()]);
});

async function waitUntilBlockedOrDone(client, done) {
  for (let i = 0; i < 200; i += 1) {
    if (done()) return;
    const { rows } = await admin.query(
      "SELECT 1 FROM pg_stat_activity WHERE pid = $1 AND wait_event_type = 'Lock'",
      [client.processID],
    );
    if (rows.length > 0) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

async function transaction(client, context, statements) {
  for (const [sql, values] of statements) await client.query(sql, values);
}

/** Resolves to the error of whichever side failed, or null for each success. */
async function race(context, one, two) {
  const errors = [null, null];
  await first.query('BEGIN');
  await second.query('BEGIN');
  await setContext(first, context);
  await setContext(second, context);
  try {
    await transaction(first, context, one);
  } catch (error) {
    errors[0] = error;
  }
  let settled = false;
  const running = (async () => {
    try {
      await transaction(second, context, two);
      await second.query('COMMIT');
    } catch (error) {
      errors[1] = error;
      await second.query('ROLLBACK');
    }
  })().finally(() => {
    settled = true;
  });
  await waitUntilBlockedOrDone(second, () => settled);
  try {
    await first.query('COMMIT');
  } catch (error) {
    errors[0] = error;
    await first.query('ROLLBACK');
  }
  await running;
  return errors.map((error) => error?.message ?? null);
}

const invariant = async (sql, values) => Number((await admin.query(sql, values)).rows[0].count);

const OPEN_WORK_OF_INACTIVE = `
  SELECT count(*) FROM task_assignees a
    JOIN project_members pm ON pm.id = a.project_member_id
    JOIN workspace_members wm ON wm.id = pm.workspace_member_id
    JOIN users u ON u.id = wm.user_id
    JOIN tasks t ON t.id = a.task_id
   WHERE a.workspace_id = $1 AND a.removed_at IS NULL AND a.status <> 'DONE'
     AND t.status_category NOT IN ('COMPLETED', 'CANCELLED')
     AND (pm.status <> 'ACTIVE' OR wm.status = 'REMOVED')`;

const assign = (t) => [
  `INSERT INTO task_assignees (workspace_id, project_id, task_id, project_member_id, assigned_by_member_id)
   VALUES ($1, $2, $3, $4, $5)`,
  [t.workspaceId, t.project.id, t.otherTask.id, t.workerPm.id, t.ownerMember.id],
];
const unassignAll = (t) => [
  'UPDATE task_assignees SET removed_at = now() WHERE project_member_id = $1 AND removed_at IS NULL',
  [t.workerPm.id],
];
const removePm = (t) => [
  "UPDATE project_members SET status = 'REMOVED', removed_at = now() WHERE id = $1",
  [t.workerPm.id],
];

/** Runs both orders on fresh data; `check` receives the tenant and both errors. */
function both(name, prepare, left, right, check) {
  it.each([
    ['first then second', false],
    ['second then first', true],
  ])(`${name}: %s`, async (_label, swapped) => {
    const t = await createTenant(admin, 'race');
    for (const [sql, values] of prepare(t)) await admin.query(sql, values);
    const [one, two] = swapped ? [right(t), left(t)] : [left(t), right(t)];
    const errors = await race(t.context, one, two);
    await check(t, swapped ? errors.reverse() : errors);
  });
}

const exactlyOneFails = (errors, code) => {
  expect(errors.filter(Boolean)).toHaveLength(1);
  expect(errors.find(Boolean)).toMatch(code);
};

describe('concurrency', () => {
  both(
    'R1 assign and remove project member',
    (t) => [unassignAll(t)],
    (t) => [assign(t)],
    (t) => [removePm(t)],
    async (t, errors) => {
      exactlyOneFails(errors, /MEMBER_HAS_OPEN_ASSIGNMENTS|ASSIGNEE_NOT_ACTIVE_MEMBER/);
      expect(await invariant(OPEN_WORK_OF_INACTIVE, [t.workspaceId])).toBe(0);
    },
  );

  const spare = (t) => [
    `INSERT INTO project_members (workspace_id, project_id, workspace_member_id, role_id, added_by_member_id)
     VALUES ($1, $2, $3, $4, $5)`,
    [t.workspaceId, t.project.id, t.spareMember.id, t.roles.contributor, t.ownerMember.id],
  ];
  both(
    'R2 add to project and remove from workspace',
    () => [],
    (t) => [spare(t)],
    (t) => [
      [
        "UPDATE workspace_members SET status = 'REMOVED', removed_at = now() WHERE id = $1",
        [t.spareMember.id],
      ],
    ],
    async (t, errors) => {
      exactlyOneFails(errors, /MEMBER_NOT_ACTIVE|MEMBER_HAS_ACTIVE_PROJECTS/);
    },
  );

  for (const [name, deactivate] of [
    [
      'deactivate user',
      (t) => ["UPDATE users SET status = 'DEACTIVATED' WHERE id = $1", [t.worker.id]],
    ],
    [
      'suspend member',
      (t) => [
        "UPDATE workspace_members SET status = 'SUSPENDED' WHERE id = $1",
        [t.workerMember.id],
      ],
    ],
  ]) {
    // Either the assignment commits before the deactivation, or it is refused.
    it(`R3 assign during ${name}: the assignment waits and is refused`, async () => {
      const t = await createTenant(admin, 'race');
      const errors = await race(t.context, [deactivate(t)], [assign(t)]);
      expect(errors[0]).toBeNull();
      expect(errors[1]).toMatch(/ASSIGNEE_NOT_ACTIVE_MEMBER/);
    });
    it(`R3 ${name} during assign: both commit, in order`, async () => {
      const t = await createTenant(admin, 'race');
      expect(await race(t.context, [assign(t)], [deactivate(t)])).toEqual([null, null]);
    });
  }

  it('R4 assign during archive is refused', async () => {
    const t = await createTenant(admin, 'race');
    const archive = ['UPDATE projects SET archived_at = now() WHERE id = $1', [t.project.id]];
    const errors = await race(t.context, [archive], [assign(t)]);
    expect(errors[1]).toMatch(/TASK_NOT_ASSIGNABLE/);
  });

  const complete = (t) => [
    `UPDATE tasks SET status_id = $2, status_category = 'COMPLETED', completed_at = now() WHERE id = $1`,
    [t.task.id, t.project.status.done.id],
  ];
  both(
    'R5 reopen task and remove member',
    (t) => [complete(t)],
    (t) => [
      [
        `UPDATE tasks SET status_id = $2, status_category = 'STARTED', completed_at = NULL WHERE id = $1`,
        [t.task.id, t.project.status.started.id],
      ],
    ],
    (t) => [removePm(t)],
    async (t, errors) => {
      exactlyOneFails(errors, /TASK_HAS_FORMER_ASSIGNEES|MEMBER_HAS_OPEN_ASSIGNMENTS/);
      expect(await invariant(OPEN_WORK_OF_INACTIVE, [t.workspaceId])).toBe(0);
    },
  );

  both(
    'R6 move task and archive status',
    () => [],
    (t) => [
      [
        `UPDATE tasks SET status_id = $2, status_category = 'BLOCKED' WHERE id = $1`,
        [t.task.id, t.project.status.blocked.id],
      ],
    ],
    (t) => [
      [
        'UPDATE workflow_statuses SET archived_at = now() WHERE id = $1',
        [t.project.status.blocked.id],
      ],
    ],
    async (t, errors) => {
      exactlyOneFails(errors, /STATUS_ARCHIVED|STATUS_IN_USE/);
    },
  );

  it('R7 two edits cannot remove both Completed statuses', async () => {
    const t = await createTenant(admin, 'race');
    const extra = await insert(admin, 'workflow_statuses', {
      workspace_id: t.workspaceId,
      project_id: t.project.id,
      name: 'Released',
      category: 'COMPLETED',
      color: 'GREEN',
      position: 9,
    });
    const archive = (id) => [
      ['UPDATE workflow_statuses SET archived_at = now() WHERE id = $1', [id]],
    ];
    const errors = await race(t.context, archive(extra.id), archive(t.project.status.done.id));
    exactlyOneFails(errors, /WORKFLOW_INVALID|deadlock/);
    expect(
      await invariant(
        `SELECT count(*) FROM workflow_statuses
          WHERE project_id = $1 AND category = 'COMPLETED' AND archived_at IS NULL`,
        [t.project.id],
      ),
    ).toBe(1);
  });

  it('R8 two Owners cannot remove each other', async () => {
    const t = await createTenant(admin, 'race');
    await insert(admin, 'workspace_member_roles', {
      workspace_id: t.workspaceId,
      workspace_member_id: t.spareMember.id,
      role_id: t.roles.owner,
    });
    const drop = (id) => [
      ['DELETE FROM workspace_member_roles WHERE workspace_member_id = $1', [id]],
    ];
    const errors = await race(t.context, drop(t.spareMember.id), drop(t.ownerMember.id));
    exactlyOneFails(errors, /LAST_OWNER|deadlock/);
    expect(
      await invariant('SELECT count(*) FROM workspace_member_roles WHERE workspace_id = $1', [
        t.workspaceId,
      ]),
    ).toBe(1);
  });
});
