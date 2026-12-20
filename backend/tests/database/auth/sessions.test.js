// Rotation, reuse detection, CSRF, revocation, rate limits and log safety.
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHarness, PASSWORD } from './harness.js';

let h;
beforeAll(async () => {
  h = await createHarness();
});
beforeEach(() => h.resetClock());
afterAll(() => h?.close());

const DAY = 86_400_000;
async function signedIn() {
  const account = await h.register();
  return { ...account, session: await h.login(account.email) };
}
const refresh = async (session, options) =>
  h.session(await h.withCookies('refresh', session, options).expect(200));
const sessionRows = (email) =>
  h.rows(
    `SELECT s.revoke_reason FROM user_sessions s JOIN users u ON u.id = s.user_id
      WHERE u.email = $1 ORDER BY s.created_at`,
    [email],
  );

describe('refresh rotation', () => {
  it('issues a new token and access token each time', async () => {
    const { session } = await signedIn();
    const next = await refresh(session);
    const third = await refresh(next);

    expect(new Set([session.refresh, next.refresh, third.refresh]).size).toBe(3);
    await h.me(third.accessToken).expect(200);
  });

  it('ends the session when a spent token is used again', async () => {
    const { email, session } = await signedIn();
    const next = await refresh(session);
    const latest = await refresh(next);

    const reuse = await h.withCookies('refresh', session).expect(401);
    expect(reuse.body.code).toBe('SESSION_INVALID');
    expect(reuse.headers['set-cookie'].join()).toMatch(/__Secure-wf_refresh=;/);
    await h.withCookies('refresh', latest).expect(401);
    await h.me(latest.accessToken).expect(401);
    expect(await sessionRows(email)).toEqual([{ revoke_reason: 'TOKEN_REUSE' }]);
    expect((await h.mailFor(email)).at(-1).subject).toMatch(/Security notice/);
  });

  it('tolerates an immediate repeat from the same browser', async () => {
    const { session } = await signedIn();
    const next = await refresh(session);

    const race = await h.withCookies('refresh', session).expect(409);
    expect(race.body.code).toBe('REFRESH_RACE');
    expect(race.headers['set-cookie']).toBeUndefined();
    await refresh(next);
  });

  it.each([
    ['from another browser', 0, 'other-browser'],
    ['after ten seconds', 11_000, 'test-browser'],
  ])('treats a repeat %s as reuse', async (_name, wait, userAgent) => {
    const { session } = await signedIn();
    const next = await refresh(session);
    h.advance(wait);

    await h.withCookies('refresh', session, { userAgent }).expect(401);
    await h.withCookies('refresh', next).expect(401);
  });

  it('keeps parallel tabs signed in', async () => {
    const { session } = await signedIn();
    const results = await Promise.all([
      h.withCookies('refresh', session),
      h.withCookies('refresh', session),
      h.withCookies('refresh', session),
    ]);

    expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409]);
    await refresh(h.session(results.find((r) => r.status === 200)));
  });

  it('expires when idle for fourteen days', async () => {
    const { session } = await signedIn();
    h.advance(15 * DAY);
    await h.withCookies('refresh', session).expect(401);
  });

  it('never outlives thirty days, however active', async () => {
    let { session } = await signedIn();
    for (const wait of [13, 13]) {
      h.advance(wait * DAY);
      session = await refresh(session);
    }
    h.advance(5 * DAY);
    await h.withCookies('refresh', session).expect(401);
  });

  it('refuses unknown and missing tokens', async () => {
    await h.withCookies('refresh', { refresh: 'unknown', csrf: 'x' }).expect(401);
    await h.post('refresh').expect(401);
  });

  it('ends when the account is suspended', async () => {
    const { email, session } = await signedIn();
    await h.admin.query("UPDATE users SET status = 'SUSPENDED' WHERE email = $1", [email]);

    await h.me(session.accessToken).expect(401);
    await h.withCookies('refresh', session).expect(401);
    expect(await sessionRows(email)).toEqual([{ revoke_reason: 'ACCOUNT_INACTIVE' }]);
  });
});

describe('CSRF and origin', () => {
  it.each(['refresh', 'logout'])('%s needs the header to match the cookie', async (path) => {
    const { session } = await signedIn();
    for (const header of [null, 'wrong']) {
      const response = await h.withCookies(path, session, { header }).expect(403);
      expect(response.body.code).toBe('CSRF_INVALID');
    }
    await refresh(session);
  });

  it.each(['refresh', 'logout'])(
    "%s rejects another session's token, even when cookie and header agree",
    async (path) => {
      const victim = await signedIn();
      const attacker = await signedIn();
      const forged = { refresh: victim.session.refresh, csrf: attacker.session.csrf };

      await h.withCookies(path, forged).expect(403);
      await refresh(victim.session);
    },
  );

  const routes = [
    'register',
    'login',
    'refresh',
    'logout',
    'logout-all',
    'verify-email',
    'forgot-password',
    'reset-password',
    'resend-verification',
  ];
  it.each(routes)('%s refuses a missing or foreign origin', async (path) => {
    for (const origin of [undefined, 'https://evil.test', 'http://localhost:5174', 'null']) {
      const call = request(h.app).post(`/api/v1/auth/${path}`).send({});
      const response = await (origin ? call.set('Origin', origin) : call);
      expect(response.status).toBe(403);
      expect(response.body.code).toBe('ORIGIN_NOT_ALLOWED');
    }
  });

  it('does not accept form posts', async () => {
    const response = await h
      .post('login')
      .type('form')
      .send('email=a%40b.test&password=whatever12');
    expect(response.status).toBe(400);
  });
});

describe('sign-out', () => {
  it('ends this session only and clears the cookies', async () => {
    const { email, session } = await signedIn();
    const other = await h.login(email);

    const response = await h.withCookies('logout', session).expect(200);
    expect(response.headers['set-cookie'].join()).toMatch(
      /__Secure-wf_refresh=;.*__Secure-wf_csrf=;/,
    );
    await h.me(session.accessToken).expect(401);
    await h.withCookies('refresh', session).expect(401);
    await h.me(other.accessToken).expect(200);
  });

  it('succeeds with no session', async () => {
    await h.post('logout').expect(200);
  });

  it('signs out everywhere with an access token', async () => {
    const { email, session } = await signedIn();
    const other = await h.login(email);
    const bystander = await signedIn();

    await h.post('logout-all').set('Authorization', `Bearer ${session.accessToken}`).expect(200);

    await h.me(session.accessToken).expect(401);
    await h.me(other.accessToken).expect(401);
    await h.withCookies('refresh', other).expect(401);
    await h.me(bystander.session.accessToken).expect(200);
  });

  it('does not sign out everywhere on cookies alone', async () => {
    const { session } = await signedIn();
    await h.withCookies('logout-all', session).expect(401);
    await h.me(session.accessToken).expect(200);
  });
});

describe('protected routes', () => {
  it('require a valid token for a live session', async () => {
    const { session } = await signedIn();
    await request(h.app).get('/api/v1/users/me').expect(401);
    await h.me('invalid').expect(401);
    await h.me(session.refresh).expect(401);

    const forged = await h.tokens.signAccess({ userId: randomUUID(), sessionId: randomUUID() });
    await h.me(forged).expect(401);
  });

  it("refuse a token that names another user's session", async () => {
    const one = await signedIn();
    const two = await signedIn();
    const [{ id }] = await h.rows(
      'SELECT s.id FROM user_sessions s JOIN users u ON u.id = s.user_id WHERE u.email = $1',
      [one.email],
    );
    const mixed = await h.tokens.signAccess({ userId: two.session.user.id, sessionId: id });
    await h.me(mixed).expect(401);
  });
});

describe('records and logs', () => {
  it('writes an audit trail', async () => {
    const { email, session } = await signedIn();
    await h.withCookies('logout', session).expect(200);
    const actions = await h.rows(
      `SELECT a.action FROM audit_logs a JOIN users u ON u.id = a.actor_user_id
        WHERE u.email = $1 ORDER BY a.created_at`,
      [email],
    );
    expect(actions.map((a) => a.action)).toEqual(['auth.registered', 'auth.login', 'auth.logout']);
  });

  it('never logs passwords, tokens or cookies', async () => {
    const { email, verifyToken, session } = await signedIn();
    await h.post('verify-email', { token: verifyToken });
    const next = await refresh(session);
    await h.withCookies('refresh', session, { userAgent: 'thief' });
    await h.post('forgot-password', { email });
    const resetToken = h.tokenFrom((await h.mailFor(email)).at(-1));
    await h.post('reset-password', { token: resetToken, password: 'another fine passphrase' });
    await h.post('login', { email, password: 'wrong secret passphrase' });
    await h.me(next.accessToken);

    const logs = h.logs();
    expect(logs).toContain('/api/v1/auth/login');
    for (const secret of [
      PASSWORD,
      'another fine passphrase',
      'wrong secret passphrase',
      verifyToken,
      resetToken,
      session.refresh,
      session.csrf,
      session.accessToken,
      next.refresh,
      '$argon2id',
      email,
    ]) {
      expect(logs).not.toContain(secret);
    }
  });
});

describe('rate limits', () => {
  let limited;
  beforeAll(async () => {
    const window = 60_000;
    limited = await createHarness({
      limits: {
        register: { ip: [2, window] },
        login: { ip: [100, window], account: [3, window] },
        forgotPassword: { ip: [100, window], account: [2, window] },
        resendVerification: { ip: [2, window], account: [100, window] },
        token: { ip: [2, window] },
        refresh: { ip: [2, window] },
      },
    });
  });
  afterAll(() => limited?.close());

  const expectLimitAfter = async (count, call) => {
    for (let i = 0; i < count; i += 1) expect((await call(i)).status).not.toBe(429);
    const response = await call(count);
    expect(response.status).toBe(429);
    expect(response.body.code).toBe('RATE_LIMITED');
    expect(response.headers['retry-after']).toBeDefined();
  };

  it('limits failed sign-ins per account, whatever the letter case', async () => {
    const { email } = await limited.register();
    await expectLimitAfter(3, (i) =>
      limited.post('login', { email: i % 2 ? email.toUpperCase() : email, password: 'wrong one' }),
    );
    await limited.post('login', { email, password: PASSWORD }).expect(429);
    // Other accounts are unaffected.
    await limited.post('login', { email: 'someone@auth.test', password: 'x' }).expect(401);
  });

  it('does not count successful sign-ins against the account', async () => {
    const account = await h.register();
    for (let i = 0; i < 6; i += 1) await limited.login(account.email);
  });

  it('limits reset requests per account', async () => {
    const email = `${randomUUID()}@auth.test`;
    await expectLimitAfter(2, () => limited.post('forgot-password', { email }));
  });

  it.each([
    ['verify-email', { token: 'x'.repeat(43) }],
    ['resend-verification', { email: 'a@auth.test' }],
    ['refresh', {}],
  ])('limits %s per address', async (path, payload) => {
    await expectLimitAfter(2, () => limited.post(path, payload));
  });

  it('uses safe limits by default', async () => {
    const { DEFAULT_LIMITS } = await import('../../../src/middleware/rateLimiter.js');
    expect(DEFAULT_LIMITS.login.account[0]).toBeLessThanOrEqual(10);
    expect(DEFAULT_LIMITS.forgotPassword.account[0]).toBeLessThanOrEqual(5);
    expect(DEFAULT_LIMITS.register.ip[0]).toBeLessThanOrEqual(20);
  });
});
