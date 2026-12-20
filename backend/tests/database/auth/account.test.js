// Session management, password change and sign-in history.
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { testEnv } from '../../helpers/testApp.js';
import { createHarness, PASSWORD } from './harness.js';

const NEW = 'an entirely different passphrase';
const DAY = 24 * 60 * 60_000;

let h;
beforeAll(async () => {
  h = await createHarness();
});
beforeEach(() => h.resetClock());
afterAll(() => h?.close());

const call = (method, path, accessToken) =>
  request(h.app)[method](`/api/v1${path}`).set('Authorization', `Bearer ${accessToken}`);
const sessions = async (token) =>
  (await call('get', '/users/me/sessions', token).expect(200)).body.data;
const change = (token, currentPassword = PASSWORD, newPassword = NEW) =>
  call('patch', '/users/me/password', token).send({ currentPassword, newPassword });

async function twoDevices() {
  const account = await h.register();
  const first = await h.login(account.email, PASSWORD, 'laptop');
  const second = await h.login(account.email, PASSWORD, 'phone');
  return { ...account, first, second };
}

describe('session list', () => {
  it('shows only your own live sessions, marking the current one', async () => {
    const mine = await twoDevices();
    await twoDevices();
    const { items, meta } = await sessions(mine.first.accessToken);

    expect(meta).toEqual({ page: 1, pageSize: 20, total: 2 });
    expect(items.map((s) => [s.userAgent, s.current]).sort()).toEqual([
      ['laptop', true],
      ['phone', false],
    ]);
    expect(Object.keys(items[0]).sort()).toEqual(
      ['createdAt', 'current', 'expiresAt', 'id', 'ipAddress', 'lastUsedAt', 'userAgent'].sort(),
    );
  });

  it('hides sessions that expired from inactivity', async () => {
    const { email, password } = await h.register();
    await h.login(email, password);
    h.advance(15 * DAY);
    const fresh = await h.login(email, password);

    expect((await sessions(fresh.accessToken)).meta.total).toBe(1);
  });

  it('paginates and refuses unsafe parameters', async () => {
    const { first } = await twoDevices();
    const response = await call('get', '/users/me/sessions?pageSize=1&page=2', first.accessToken);
    expect(response.body.data.items).toHaveLength(1);
    for (const query of ['pageSize=101', 'page=0', 'userId=1']) {
      await call('get', `/users/me/sessions?${query}`, first.accessToken).expect(400);
    }
  });

  it('requires a token', async () => {
    await request(h.app).get('/api/v1/users/me/sessions').expect(401);
    await request(h.app).get('/api/v1/users/me/login-history').expect(401);
    await request(h.app).delete(`/api/v1/users/me/sessions/${randomUUID()}`).expect(401);
    await request(h.app).patch('/api/v1/users/me/password').send({}).expect(401);
  });
});

describe('revoking a session', () => {
  it('cuts off that device at once', async () => {
    const { first, second } = await twoDevices();
    const target = (await sessions(first.accessToken)).items.find((s) => !s.current);
    await call('delete', `/users/me/sessions/${target.id}`, first.accessToken).expect(200);

    await h.me(second.accessToken).expect(401);
    await h.withCookies('refresh', second, { userAgent: 'phone' }).expect(401);
    await h.me(first.accessToken).expect(200);
    await call('delete', `/users/me/sessions/${target.id}`, first.accessToken).expect(404);
  });

  it('clears the cookies when it is the current one', async () => {
    const { first } = await twoDevices();
    const own = (await sessions(first.accessToken)).items.find((s) => s.current);
    const response = await call('delete', `/users/me/sessions/${own.id}`, first.accessToken);

    expect(response.headers['set-cookie']).toHaveLength(2);
    await h.me(first.accessToken).expect(401);
  });

  it("hides another user's session", async () => {
    const mine = await twoDevices();
    const other = await twoDevices();
    const target = (await sessions(other.first.accessToken)).items[0];

    await call('delete', `/users/me/sessions/${target.id}`, mine.first.accessToken).expect(404);
    expect((await sessions(other.first.accessToken)).meta.total).toBe(2);
    await call('delete', '/users/me/sessions/not-an-id', mine.first.accessToken).expect(400);
  });
});

describe('changing the password', () => {
  it('keeps this session, ends the others and sends a notice', async () => {
    const { email, first, second } = await twoDevices();
    await change(first.accessToken).expect(200);

    await h.me(first.accessToken).expect(200);
    await h.me(second.accessToken).expect(401);
    await h.post('login', { email, password: PASSWORD }).expect(401);
    await h.login(email, NEW);
    expect((await h.mailFor(email)).at(-1).subject).toMatch(/password was changed/);
  });

  it('makes outstanding reset links useless', async () => {
    const { email, first } = await twoDevices();
    await h.post('forgot-password', { email }).expect(202);
    const token = h.tokenFrom((await h.mailFor(email)).at(-1));
    await change(first.accessToken).expect(200);

    await h.post('reset-password', { token, password: 'yet another passphrase' }).expect(400);
  });

  it('needs the current password', async () => {
    const { email, first } = await twoDevices();
    const response = await change(first.accessToken, 'not the password').expect(400);

    expect(response.body.code).toBe('INVALID_PASSWORD');
    await h.login(email);
  });

  it.each([
    ['a weak password', 'short'],
    ['the same password', PASSWORD],
  ])('refuses %s', async (_name, next) => {
    const { first } = await twoDevices();
    await change(first.accessToken, PASSWORD, next).expect(400);
  });

  it('lets only one of two simultaneous changes win', async () => {
    const { first, second } = await twoDevices();
    const results = await Promise.all([
      change(first.accessToken, PASSWORD, NEW),
      change(second.accessToken, PASSWORD, 'a rival passphrase'),
    ]);
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
  });

  it('limits attempts per account', async () => {
    const limited = await createHarness({ limits: {} });
    try {
      const { email } = await limited.register();
      const { accessToken } = await limited.login(email);
      const attempt = () =>
        request(limited.app)
          .patch('/api/v1/users/me/password')
          .set('Authorization', `Bearer ${accessToken}`)
          .send({ currentPassword: 'wrong', newPassword: NEW });
      for (let i = 0; i < 5; i += 1) await attempt().expect(400);
      await attempt().expect(429);
    } finally {
      await limited.close();
    }
  });

  it('logs neither password', async () => {
    const { first } = await twoDevices();
    await change(first.accessToken).expect(200);
    expect(h.logs()).not.toContain(PASSWORD);
    expect(h.logs()).not.toContain(NEW);
  });
});

describe('sign-in history', () => {
  it('lists your own attempts, newest first, without internal fields', async () => {
    const { email } = await h.register();
    await h.post('login', { email, password: 'wrong' }).expect(401);
    const { accessToken } = await h.login(email);
    await twoDevices();
    const response = await call('get', '/users/me/login-history', accessToken).expect(200);
    const { items, meta } = response.body.data;

    expect(meta.total).toBe(2);
    expect(items.map((e) => e.outcome)).toEqual(['SUCCESS', 'BAD_CREDENTIALS']);
    expect(items[0]).not.toHaveProperty('emailHash');
  });
});

describe('replacement CSRF token', () => {
  const ask = (refresh) =>
    request(h.app)
      .get('/api/v1/auth/csrf')
      .set('Origin', testEnv.FRONTEND_URL)
      .set('Cookie', `__Secure-wf_refresh=${refresh}`);

  it('works with the next refresh', async () => {
    const { first } = await twoDevices();
    const response = await ask(first.refresh).expect(200);
    const csrf = response.body.data.csrfToken;

    await h.withCookies('refresh', { ...first, csrf }, { userAgent: 'laptop' }).expect(200);
  });

  it('is refused without a live session', async () => {
    await request(h.app).get('/api/v1/auth/csrf').expect(401);
    await ask('x'.repeat(43)).expect(401);
  });
});
