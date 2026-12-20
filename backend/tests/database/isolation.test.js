import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { RLS_TABLES, USER_TABLES, WORKSPACE_TABLES } from './helpers/expected.js';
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

const can = async (table, privilege) =>
  (await app.query('SELECT has_table_privilege($1, $2) AS ok', [table, privilege])).rows[0].ok;

const count = async (sql, values) => Number((await app.query(sql, values)).rows[0].count);

/** The rows of a table that belong to tenant B, read with the admin connection. */
function foreignRows(table) {
  if (table === 'workspaces') return ['id = $1', b.workspaceId];
  if (table === 'role_permissions') return ['role_id = $1', b.customRoleId];
  if (USER_TABLES.includes(table)) return ['user_id = $1', b.owner.id];
  return ['workspace_id = $1', b.workspaceId];
}

describe.each(RLS_TABLES)('%s', (table) => {
  it('has rows for both tenants (otherwise isolation proves nothing)', async () => {
    const [where, value] = foreignRows(table);
    const { rows } = await admin.query(`SELECT count(*) FROM ${table} WHERE ${where}`, [value]);
    expect(Number(rows[0].count)).toBeGreaterThan(0);
  });

  it('shows nothing without a context', async () => {
    if (!(await can(table, 'SELECT'))) {
      await rejects(app, `SELECT * FROM ${table}`, /42501/);
      return;
    }
    // System roles and their permissions are readable by design.
    const where = {
      roles: 'WHERE workspace_id IS NOT NULL',
      role_permissions: 'WHERE role_id IN (SELECT id FROM roles WHERE workspace_id IS NOT NULL)',
    }[table];
    await rollback(app, null, async () => {
      expect(await count(`SELECT count(*) FROM ${table} ${where ?? ''}`)).toBe(0);
    });
  });

  it('hides the other tenant from reads, updates and deletes', async () => {
    const [where, value] = foreignRows(table);
    for (const privilege of ['SELECT', 'UPDATE', 'DELETE']) {
      const column = table === 'notifications' ? 'read_at' : null;
      const allowed = column ? privilege !== 'DELETE' : await can(table, privilege);
      if (!allowed) continue;
      const first = (
        await admin.query(
          `SELECT column_name FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = $1 ORDER BY ordinal_position LIMIT 1`,
          [table],
        )
      ).rows[0].column_name;
      const target = column ?? first;
      const sql = {
        SELECT: `SELECT * FROM ${table} WHERE ${where}`,
        UPDATE: `UPDATE ${table} SET ${target} = ${target} WHERE ${where}`,
        DELETE: `DELETE FROM ${table} WHERE ${where}`,
      }[privilege];
      await rollback(app, a.context, async () => {
        expect((await app.query(sql, [value])).rowCount, privilege).toBe(0);
      });
    }
  });

  it('refuses to insert a row for the other tenant', async () => {
    const [where, value] = foreignRows(table);
    const { rows } = await admin.query(`SELECT * FROM ${table} WHERE ${where} LIMIT 1`, [value]);
    const row = { ...rows[0] };
    if ('id' in row && table !== 'workspaces') row.id = randomUUID();
    // Fails on the missing privilege or on the policy, never on a later constraint.
    await rejects(
      app,
      [[`INSERT INTO ${table} SELECT * FROM jsonb_populate_record(NULL::${table}, $1)`, [row]]],
      /42501/,
      a.context,
    );
  });
});

describe('visibility inside the current tenant', () => {
  it.each(WORKSPACE_TABLES.filter((table) => table !== 'outbox_events'))(
    '%s: an unfiltered read returns only this workspace',
    async (table) => {
      await rollback(app, { workspaceId: a.workspaceId }, async () => {
        const { rows } = await app.query(`SELECT DISTINCT workspace_id FROM ${table}`);
        const seen = rows.map((r) => r.workspace_id).filter(Boolean);
        expect(seen).toEqual([a.workspaceId]);
      });
    },
  );

  it.each(USER_TABLES)('%s: an unfiltered read returns only this user', async (table) => {
    await rollback(app, { userId: a.owner.id }, async () => {
      const { rows } = await app.query(`SELECT DISTINCT user_id FROM ${table}`);
      expect(rows).toEqual([{ user_id: a.owner.id }]);
    });
  });

  it('personal rows stay private from another member of the same workspace', async () => {
    await rollback(app, { userId: a.worker.id, workspaceId: a.workspaceId }, async () => {
      expect(await count('SELECT count(*) FROM personal_tasks')).toBe(0);
    });
  });
});

describe('special policies', () => {
  it('lists a user their own workspaces without a workspace context', async () => {
    await rollback(app, { userId: a.owner.id }, async () => {
      const { rows } = await app.query('SELECT id FROM workspaces');
      expect(rows).toEqual([{ id: a.workspaceId }]);
      const members = await app.query('SELECT DISTINCT user_id FROM workspace_members');
      expect(members.rows).toEqual([{ user_id: a.owner.id }]);
    });
  });

  it('does not let the own-membership rule write', async () => {
    await rollback(app, { userId: a.owner.id }, async () => {
      const result = await app.query('UPDATE workspace_members SET job_title = $1', ['x']);
      expect(result.rowCount).toBe(0);
    });
  });

  it('protects system roles and permissions from the application', async () => {
    await rollback(app, a.context, async () => {
      const updated = await app.query(
        "UPDATE roles SET name = 'x' WHERE workspace_id IS NULL RETURNING id",
      );
      expect(updated.rowCount).toBe(0);
      const deleted = await app.query(
        'DELETE FROM role_permissions WHERE role_id IN (SELECT id FROM roles WHERE is_system)',
      );
      expect(deleted.rowCount).toBe(0);
    });
    await rejects(app, 'DELETE FROM permissions', /42501/, a.context);
    await rejects(
      app,
      "INSERT INTO roles (scope, key, name, is_system) VALUES ('PROJECT', 'x', 'x', true)",
      /42501/,
      a.context,
    );
  });

  it('lets platform audit events be written but not read back', async () => {
    await accepts(app, "INSERT INTO audit_logs (action) VALUES ('login.failed')", {
      userId: a.owner.id,
    });
    await rejects(
      app,
      "INSERT INTO audit_logs (action) VALUES ('x') RETURNING id",
      /row-level security/,
      { userId: a.owner.id },
    );
    await rejects(
      app,
      [['INSERT INTO audit_logs (action, actor_user_id) VALUES ($1, $2)', ['x', b.owner.id]]],
      /row-level security/,
      a.context,
    );
  });

  it('lets notifications be marked read and nothing else', async () => {
    await accepts(app, 'UPDATE notifications SET read_at = now()', a.context);
    await rejects(app, "UPDATE notifications SET title = 'x'", /42501/, a.context);
  });

  it('finds an invitation only by its token', async () => {
    await rollback(app, { userId: b.owner.id }, async () => {
      expect(await count('SELECT count(*) FROM workspace_invitations')).toBe(0);
      const { rows } = await app.query('SELECT * FROM find_invitation($1)', [
        a.invitation.token_hash,
      ]);
      expect(rows).toMatchObject([{ id: a.invitation.id, workspace_id: a.workspaceId }]);
      expect(await count('SELECT count(*) FROM find_invitation($1)', ['wrong'])).toBe(0);
    });
  });
});

describe('denied privileges', () => {
  it.each([
    'TRUNCATE tasks',
    'DELETE FROM users',
    'DELETE FROM tasks',
    'DELETE FROM projects',
    'DELETE FROM workspaces',
    'DELETE FROM workspace_members',
    'DELETE FROM workflow_statuses',
    "UPDATE activity_logs SET action = 'x'",
    'DELETE FROM audit_logs',
    'DELETE FROM task_status_history',
    'SELECT * FROM job_runs',
    'SELECT * FROM outbox_events',
    'SELECT * FROM _prisma_migrations',
    'CREATE TABLE nope (id int)',
    'ALTER TABLE tasks DISABLE TRIGGER ALL',
    'ALTER TABLE tasks DISABLE ROW LEVEL SECURITY',
    'DROP POLICY tenant ON tasks',
    'SET ROLE wf_migrator',
    'SET ROLE wf_definer',
    'SET ROLE wf_app',
    "SELECT purge_audit_logs('2000-01-01')",
  ])('%s', async (sql) => {
    await rejects(app, sql, /42501/, a.context);
  });
});
