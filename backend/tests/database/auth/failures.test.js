// Races and failure cases across the authentication flows, and the database role they run on.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { inject } from 'vitest';
import pg from 'pg';
import { createHarness, PASSWORD } from './harness.js';

const NEW = 'a completely new passphrase';
const ROUNDS = 5;

let h;
beforeAll(async () => {
  h = await createHarness();
});
beforeEach(() => h.resetClock());
afterAll(() => h?.close());

const live = async (table, email) =>
  (
    await h.rows(
      `SELECT t.id FROM ${table} t JOIN users u ON u.id = t.user_id
        WHERE u.email = $1 AND t.used_at IS NULL`,
      [email],
    )
  ).length;
const openSessions = async (email) =>
  (
    await h.rows(
      `SELECT s.id FROM user_sessions s JOIN users u ON u.id = s.user_id
        WHERE u.email = $1 AND s.revoked_at IS NULL`,
      [email],
    )
  ).length;
const thrice = (work) => Promise.all([work(), work(), work()]);

describe('simultaneous link requests', () => {
  it.each([
    ['forgot-password', 'password_reset_tokens'],
    ['resend-verification', 'email_verification_tokens'],
  ])('%s leaves only one usable link', async (path, table) => {
    for (let round = 0; round < ROUNDS; round += 1) {
      const { email } = await h.register();
      const results = await thrice(() => h.post(path, { email }));

      expect(results.map((r) => r.status)).toEqual([202, 202, 202]);
      expect(await live(table, email)).toBe(1);
    }
  });
});

describe('sessions during a password reset', () => {
  async function resetToken(email) {
    await h.post('forgot-password', { email }).expect(202);
    return h.tokenFrom((await h.mailFor(email)).at(-1));
  }

  it('no sign-in with the old password survives', async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      const { email } = await h.register();
      const token = await resetToken(email);
      const [reset, ...logins] = await Promise.all([
        h.post('reset-password', { token, password: NEW }),
        h.post('login', { email, password: PASSWORD }),
        h.post('login', { email, password: PASSWORD }),
      ]);

      expect(reset.status).toBe(200);
      for (const login of logins) expect([200, 401]).toContain(login.status);
      expect(await openSessions(email)).toBe(0);
    }
  });

  it('no refresh keeps a session alive', async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      const { email } = await h.register();
      const session = await h.login(email);
      const token = await resetToken(email);
      const [reset, refreshed] = await Promise.all([
        h.post('reset-password', { token, password: NEW }),
        h.withCookies('refresh', session),
      ]);

      expect(reset.status).toBe(200);
      expect([200, 401]).toContain(refreshed.status);
      if (refreshed.status === 200) {
        const next = h.session(refreshed);
        await h.me(next.accessToken).expect(401);
        await h.withCookies('refresh', next).expect(401);
      }
      expect(await openSessions(email)).toBe(0);
    }
  });
});

describe('sign-out during a refresh', () => {
  it('always ends the session', async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      const { email } = await h.register();
      const session = await h.login(email);
      const [logout] = await Promise.all([
        h.withCookies('logout', session),
        h.withCookies('refresh', session),
      ]);

      expect(logout.status).toBe(200);
      expect(await openSessions(email)).toBe(0);
    }
  });
});

describe('inactive accounts', () => {
  it.each(['SUSPENDED', 'DEACTIVATED'])('a %s account gets nothing', async (status) => {
    const { email } = await h.register();
    const session = await h.login(email);
    await h.post('forgot-password', { email }).expect(202);
    const token = h.tokenFrom((await h.mailFor(email)).at(-1));
    const sent = (await h.mailFor(email)).length;
    await h.admin.query('UPDATE users SET status = $2 WHERE email = $1', [email, status]);

    await h.post('login', { email, password: PASSWORD }).expect(401);
    await h.me(session.accessToken).expect(401);
    await h.withCookies('refresh', session).expect(401);
    await h.post('reset-password', { token, password: NEW }).expect(400);
    await h.post('forgot-password', { email }).expect(202);
    await h.post('resend-verification', { email }).expect(202);
    expect(await h.mailFor(email)).toHaveLength(sent);
    const [{ outcome }] = await h.rows(
      `SELECT e.outcome FROM login_events e JOIN users u ON u.id = e.user_id
        WHERE u.email = $1 ORDER BY e.created_at DESC LIMIT 1`,
      [email],
    );
    expect(outcome).toBe(status);
  });
});

describe('the role that serves requests', () => {
  let client;
  beforeAll(async () => {
    client = new pg.Client({ connectionString: inject('testUrl') });
    await client.connect();
  });
  afterAll(() => client?.end());

  it('cannot bypass Row-Level Security', async () => {
    const { rows } = await client.query(
      'SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user',
    );
    expect(rows).toEqual([{ rolsuper: false, rolbypassrls: false }]);
  });

  it.each([
    'DELETE FROM users',
    'DELETE FROM user_sessions',
    'DELETE FROM refresh_tokens',
    'DELETE FROM login_events',
    "UPDATE login_events SET outcome = 'SUCCESS'",
    "UPDATE audit_logs SET action = 'x'",
    'SELECT * FROM outbox_events',
  ])('is refused: %s', async (sql) => {
    await expect(client.query(sql)).rejects.toMatchObject({ code: '42501' });
  });

  it('reads no audit rows without a context', async () => {
    await h.register();
    expect((await client.query('SELECT * FROM audit_logs')).rows).toEqual([]);
  });
});
