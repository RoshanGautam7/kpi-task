import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { catalogueDefinitions, catalogueProblems } from './helpers/catalogue.js';
import { connectAdmin, rollback } from './helpers/db.js';
import { migrate, prisma } from './helpers/migrate.js';

let admin;
beforeAll(async () => {
  admin = await connectAdmin();
});
afterAll(() => admin?.end());

describe('catalogue (C1–C8)', () => {
  it('matches the expected roles, security, grants, triggers, functions and constraints', async () => {
    expect(await catalogueProblems(admin)).toEqual([]);
  });

  it('matches the reviewed definitions', async () => {
    await expect(await catalogueDefinitions(admin)).toMatchFileSnapshot('./catalogue.snapshot.txt');
  });
});

describe('the checks detect removed or added controls (M1)', () => {
  it.each([
    ['a dropped policy', 'DROP POLICY tenant ON tasks', /policy missing: tasks/],
    ['a weakened policy', 'ALTER POLICY tenant ON tasks USING (true)', null],
    ['disabled security', 'ALTER TABLE tasks DISABLE ROW LEVEL SECURITY', /RLS enabled wrong/],
    ['unforced security', 'ALTER TABLE tasks NO FORCE ROW LEVEL SECURITY', /RLS forced wrong/],
    ['a dropped trigger', 'DROP TRIGGER trg_20_assignment ON task_assignees', /trigger missing/],
    [
      'a disabled trigger',
      'ALTER TABLE tasks DISABLE TRIGGER trg_10_immutable',
      /trigger disabled/,
    ],
    ['a stray grant', 'GRANT DELETE ON tasks TO wf_app', /grant unexpected/],
    ['a public grant', 'GRANT SELECT ON users TO PUBLIC', /grant unexpected: PUBLIC/],
    ['a new table', 'CREATE TABLE extra (id int)', /table unexpected: extra/],
    [
      'a dropped check',
      'ALTER TABLE tasks DROP CONSTRAINT ck_task_title',
      /check constraint missing/,
    ],
    ['a public function', 'GRANT EXECUTE ON FUNCTION guard_assignment() TO PUBLIC', null],
    [
      'a replaced function body',
      `CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger LANGUAGE plpgsql
         SET search_path = pg_catalog AS 'BEGIN RETURN NEW; END'`,
      null,
    ],
  ])('%s', async (_name, change, message) => {
    const before = await catalogueDefinitions(admin);
    await rollback(admin, null, async () => {
      if (change.includes('FUNCTION guard_assignment')) {
        await admin.query('SET LOCAL ROLE wf_definer');
      }
      await admin.query(change);
      await admin.query('RESET ROLE');
      const problems = (await catalogueProblems(admin)).join('\n');
      // A change that keeps every name is caught by the definition snapshot.
      if (message) expect(problems).toMatch(message);
      else if (problems === '') expect(await catalogueDefinitions(admin)).not.toBe(before);
    });
  });
});

describe('migrations (M2, M3)', () => {
  it('change nothing when deployed again', () => {
    expect(migrate(inject('adminUrl'))).toMatch(/No pending migrations/);
  });

  it('can run the system seed again without adding rows (B10)', async () => {
    const seed = readFileSync(
      path.resolve(
        import.meta.dirname,
        '../../prisma/migrations/20261129000003_system_seed/migration.sql',
      ),
      'utf8',
    );
    const totals = async () =>
      (
        await admin.query(`SELECT (SELECT count(*) FROM permissions) AS permissions,
          (SELECT count(*) FROM roles WHERE is_system) AS roles,
          (SELECT count(*) FROM role_permissions p JOIN roles r ON r.id = p.role_id
            WHERE r.is_system) AS mappings`)
      ).rows[0];
    const before = await totals();
    await admin.query(seed);
    expect(await totals()).toEqual(before);
    expect(before).toMatchObject({ permissions: '36', roles: '8' });
  });

  it('seeds the permission matrix', async () => {
    const { rows } = await admin.query(`SELECT r.scope || '.' || r.key AS role,
        array_agg(p.key) AS permissions
      FROM roles r JOIN role_permissions rp ON rp.role_id = r.id
      JOIN permissions p ON p.id = rp.permission_id
      WHERE r.is_system GROUP BY 1`);
    const of = Object.fromEntries(rows.map((r) => [r.role, r.permissions]));

    expect(of['WORKSPACE.owner']).toHaveLength(36);
    expect(of['WORKSPACE.owner']).not.toEqual(of['WORKSPACE.admin']);
    expect(of['WORKSPACE.admin']).not.toContain('workspace.delete');
    expect(of['WORKSPACE.viewer'].sort()).toEqual([
      'performance.view_own',
      'user.view',
      'workspace.view',
    ]);
    expect(of['PROJECT.manager']).toContain('project.manage_workflow');
    expect(of['PROJECT.manager']).not.toContain('project.delete');
    expect(of['PROJECT.contributor']).not.toContain('task.change_status');
    expect(of['PROJECT.viewer'].sort()).toEqual(['project.view', 'report.view', 'task.view']);
  });

  it('shows no drift between the Prisma schema and the database (supplementary)', () => {
    const result = prisma(
      inject('adminUrl'),
      'migrate',
      'diff',
      '--from-config-datasource',
      '--to-schema',
      'prisma/schema.prisma',
      '--exit-code',
    );
    expect(result.output).toMatch(/empty migration|No difference/i);
    expect(result.status).toBe(0);
  });
});
