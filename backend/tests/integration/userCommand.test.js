import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { testSettings } from '../helpers/testApp.js';
import { buildIntegration, createAdmin, founder, RUN_DB, truncateAll } from './helpers.js';

const SCRIPT = path.resolve(import.meta.dirname, '../../scripts/user.js');

describe.skipIf(!RUN_DB)('npm run user (integration)', () => {
  let h;
  let admin;

  beforeAll(async () => {
    h = buildIntegration();
    admin = await createAdmin();
  });
  afterAll(async () => {
    await h?.db.disconnect();
    await admin?.end();
  });
  beforeEach(async () => {
    await truncateAll(admin);
  });

  const run = (args, lines = []) =>
    spawnSync(process.execPath, [SCRIPT, ...args], {
      input: lines.map((line) => `${line}\n`).join(''),
      env: { ...testSettings, ...process.env },
      encoding: 'utf8',
    });
  const answers = [founder.fullName, founder.username, founder.email, founder.password];

  it('creates the first account without echoing the password', async () => {
    const result = run(['create'], answers);

    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
    expect(result.stdout).not.toContain(founder.password);
    await expect(h.signIn(founder)).resolves.toMatchObject({ user: { username: 'founder' } });
  });

  it('unlocks an account', async () => {
    run(['create'], answers);
    for (let i = 0; i < 5; i += 1) {
      await h.signIn({ ...founder, password: 'wrong-password-1' }).catch(() => {});
    }

    expect(run(['unlock', founder.username]).status).toBe(0);
    await expect(h.signIn(founder)).resolves.toBeTruthy();
  });

  it('reports mistakes without creating anything', async () => {
    expect(run(['create'], ['A', 'a@b', 'not-an-email', 'short']).status).toBe(1);
    expect(run(['unlock', 'nobody']).status).toBe(1);
    expect((await h.team.listMembers()).items).toHaveLength(0);
  });
});
