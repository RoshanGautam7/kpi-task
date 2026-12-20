// Registration, verification, sign-in and password reset.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHarness, PASSWORD } from './harness.js';

let h;
beforeAll(async () => {
  h = await createHarness();
});
beforeEach(() => h.resetClock());
afterAll(() => h?.close());

const address = () => `${randomUUID()}@auth.test`;
const userRow = async (email) => (await h.rows('SELECT * FROM users WHERE email = $1', [email]))[0];
const body = (response) => ({ ...response.body, requestId: undefined });
const MINUTE = 60_000;

describe('registration', () => {
  it('creates an unverified account with an Argon2id hash and sends a link', async () => {
    const { email, verifyToken } = await h.register();
    const user = await userRow(email);

    expect(user.password_hash).toMatch(/^\$argon2id\$/);
    expect(user.email_verified_at).toBeNull();
    expect(user.is_platform_admin).toBe(false);
    expect(verifyToken).toHaveLength(43);
    const stored = await h.rows(
      'SELECT token_hash FROM email_verification_tokens WHERE user_id = $1',
      [user.id],
    );
    expect(stored).toEqual([{ token_hash: h.tokens.hash(verifyToken) }]);
  });

  it('normalises the email address', async () => {
    const email = address();
    await h
      .post('register', { email: `  ${email.toUpperCase()} `, password: PASSWORD, fullName: 'N' })
      .expect(202);
    expect(await userRow(email)).toBeDefined();
  });

  it('answers the same for an existing address and changes nothing', async () => {
    const { email } = await h.register();
    const before = await userRow(email);
    const again = await h.post('register', {
      email,
      password: 'another long password',
      fullName: 'X',
    });
    const fresh = await h.post('register', {
      email: address(),
      password: PASSWORD,
      fullName: 'Y',
    });

    expect(again.status).toBe(202);
    expect(body(again)).toEqual(body(fresh));
    expect(await userRow(email)).toEqual(before);
    const notices = await h.mailFor(email);
    expect(notices.at(-1).subject).toMatch(/already have/);
  });

  it('creates one account when the same address registers twice at once', async () => {
    const email = address();
    const send = () => h.post('register', { email, password: PASSWORD, fullName: 'Twin' });
    const results = await Promise.all([send(), send(), send()]);

    expect(results.map((r) => r.status)).toEqual([202, 202, 202]);
    expect(await h.rows('SELECT 1 FROM users WHERE email = $1', [email])).toHaveLength(1);
  });

  it.each([
    ['a short password', { password: 'short' }],
    ['a very long password', { password: 'x'.repeat(129) }],
    ['a common password', { password: 'Password123' }],
    ['a bad email', { email: 'nope' }],
    ['a blank name', { fullName: '   ' }],
    ['a name with control characters', { fullName: 'a\u0000b' }],
    ['an unknown field', { isPlatformAdmin: true }],
    ['a wrong type', { password: ['x'] }],
  ])('rejects %s', async (_name, override) => {
    const response = await h.post('register', {
      email: address(),
      password: PASSWORD,
      fullName: 'V',
      ...override,
    });
    expect(response.status).toBe(400);
    expect(response.body.code).toBe('VALIDATION_ERROR');
    expect(JSON.stringify(response.body)).not.toContain(PASSWORD);
  });
});

describe('email verification', () => {
  it('verifies once', async () => {
    const { email, verifyToken } = await h.register();

    await h.post('verify-email', { token: verifyToken }).expect(200);
    expect((await userRow(email)).email_verified_at).not.toBeNull();
    const reuse = await h.post('verify-email', { token: verifyToken }).expect(400);
    expect(reuse.body.code).toBe('INVALID_TOKEN');
  });

  it('accepts only one of two simultaneous uses', async () => {
    const { verifyToken } = await h.register();
    const use = () => h.post('verify-email', { token: verifyToken });
    const statuses = (await Promise.all([use(), use()])).map((r) => r.status);
    expect(statuses.sort()).toEqual([200, 400]);
  });

  it('expires after a day', async () => {
    const { verifyToken } = await h.register();
    h.advance(25 * 60 * MINUTE);
    await h.post('verify-email', { token: verifyToken }).expect(400);
  });

  it('replaces the old link on resend, and says nothing about other addresses', async () => {
    const { email, verifyToken } = await h.register();
    const known = await h.post('resend-verification', { email }).expect(202);
    const unknown = await h.post('resend-verification', { email: address() }).expect(202);
    const messages = await h.mailFor(email);

    expect(body(known)).toEqual(body(unknown));
    await h.post('verify-email', { token: verifyToken }).expect(400);
    await h.post('verify-email', { token: h.tokenFrom(messages.at(-1)) }).expect(200);
    await h.post('resend-verification', { email }).expect(202);
    expect(await h.mailFor(email)).toHaveLength(messages.length);
  });
});

describe('sign-in', () => {
  it('returns a session without leaking secrets', async () => {
    const { email } = await h.register();
    const session = await h.login(email);

    expect(session.expiresIn).toBe(600);
    expect(session.user).toEqual({
      id: expect.any(String),
      email,
      fullName: 'Test Person',
      emailVerified: false,
      timezone: 'UTC',
      theme: 'system',
    });
    expect(session.refreshToken).toBeUndefined();
    expect(JSON.stringify(session.user)).not.toMatch(/argon2/);
    await h.me(session.accessToken).expect(200);
  });

  it('sets secure cookies', async () => {
    const { email } = await h.register();
    const response = await h.post('login', { email, password: PASSWORD }).expect(200);
    const session = h.session(response);
    const refresh = session.cookies['__Secure-wf_refresh'].line;
    const csrf = session.cookies['__Secure-wf_csrf'].line;

    for (const flag of [
      /HttpOnly/,
      /Secure/,
      /SameSite=Strict/,
      /Path=\/api\/v1\/auth/,
      /Expires=/,
    ]) {
      expect(refresh).toMatch(flag);
    }
    expect(csrf).toMatch(/Secure/);
    expect(csrf).toMatch(/SameSite=Strict/);
    expect(csrf).not.toMatch(/HttpOnly/);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.text).not.toContain(session.refresh);
  });

  it('stores only a hash of the refresh token', async () => {
    const { email } = await h.register();
    const { refresh } = await h.login(email);
    const found = await h.rows(
      'SELECT token_hash FROM refresh_tokens WHERE token_hash IN ($1, $2)',
      [refresh, h.tokens.hash(refresh)],
    );
    expect(found).toEqual([{ token_hash: h.tokens.hash(refresh) }]);
  });

  it('answers the same for a wrong password, unknown email and suspended account', async () => {
    const { email } = await h.register();
    const suspended = await h.register();
    await h.admin.query("UPDATE users SET status = 'SUSPENDED' WHERE email = $1", [
      suspended.email,
    ]);

    const responses = await Promise.all(
      [
        { email, password: 'the wrong password' },
        { email: address(), password: PASSWORD },
        { email: suspended.email, password: PASSWORD },
      ].map((attempt) => h.post('login', attempt)),
    );

    for (const response of responses) {
      expect(response.status).toBe(401);
      expect(body(response)).toEqual(body(responses[0]));
      expect(response.headers['set-cookie']).toBeUndefined();
    }
    const user = await userRow(suspended.email);
    const events = await h.rows('SELECT outcome FROM login_events WHERE user_id = $1', [user.id]);
    expect(events).toEqual([{ outcome: 'SUSPENDED' }]);
  });

  it('upgrades an outdated password hash', async () => {
    const { email } = await h.register();
    // The reference implementation's hash of "password" at lower cost.
    await h.admin.query('UPDATE users SET password_hash = $2 WHERE email = $1', [
      email,
      '$argon2id$v=19$m=65536,t=2,p=1$c29tZXNhbHQ$CTFhFdXPJO1aFaMaO6Mm5c8y7cJHAph8ArZWb2GRPPc',
    ]);
    await h.login(email, 'password');
    expect((await userRow(email)).password_hash).toMatch(/m=65536,t=3,p=1/);
  });
});

describe('password reset', () => {
  async function requestReset(email) {
    await h.post('forgot-password', { email }).expect(202);
    return h.tokenFrom((await h.mailFor(email)).at(-1));
  }
  const NEW = 'a completely new passphrase';

  it('answers the same whether or not the account exists', async () => {
    const { email } = await h.register();
    const missing = address();
    const known = await h.post('forgot-password', { email }).expect(202);
    const unknown = await h.post('forgot-password', { email: missing }).expect(202);

    expect(body(known)).toEqual(body(unknown));
    expect(await h.mailFor(missing)).toEqual([]);
  });

  it('changes the password, ends every session and verifies the address', async () => {
    const { email } = await h.register();
    const one = await h.login(email);
    const two = await h.login(email);
    const token = await requestReset(email);

    await h.post('reset-password', { token, password: NEW }).expect(200);

    await h.me(one.accessToken).expect(401);
    await h.withCookies('refresh', two).expect(401);
    await h.post('login', { email, password: PASSWORD }).expect(401);
    await h.login(email, NEW);
    expect((await userRow(email)).email_verified_at).not.toBeNull();
    expect((await h.mailFor(email)).at(-1).subject).toMatch(/password was changed/);
  });

  it('works only once, even when used twice at the same moment', async () => {
    const { email } = await h.register();
    const token = await requestReset(email);
    const use = () => h.post('reset-password', { token, password: NEW });

    const statuses = (await Promise.all([use(), use()])).map((r) => r.status);
    expect(statuses.sort()).toEqual([200, 400]);
    await use().expect(400);
  });

  it('expires after thirty minutes', async () => {
    const { email } = await h.register();
    const token = await requestReset(email);
    h.advance(31 * MINUTE);
    await h.post('reset-password', { token, password: NEW }).expect(400);
  });

  it('honours only the newest link', async () => {
    const { email } = await h.register();
    const old = await requestReset(email);
    const current = await requestReset(email);

    await h.post('reset-password', { token: old, password: NEW }).expect(400);
    await h.post('reset-password', { token: current, password: NEW }).expect(200);
  });

  it('applies the password policy without spending the link', async () => {
    const { email } = await h.register();
    const token = await requestReset(email);

    await h.post('reset-password', { token, password: 'short' }).expect(400);
    await h.post('reset-password', { token, password: NEW }).expect(200);
  });

  it('does not accept a verification link as a reset link', async () => {
    const { verifyToken } = await h.register();
    await h.post('reset-password', { token: verifyToken, password: NEW }).expect(400);
  });
});

describe('mail queue', () => {
  const queued = () =>
    h.rows("SELECT * FROM outbox_events WHERE status = 'PENDING' ORDER BY created_at DESC");

  it('keeps no readable token and empties the payload after delivery', async () => {
    const email = address();
    await h.post('register', { email, password: PASSWORD, fullName: 'Q' }).expect(202);
    const [event] = await queued();
    const [message] = await h.mailFor(email);

    expect(JSON.stringify(event.payload)).not.toContain(h.tokenFrom(message));
    expect(JSON.stringify(event.payload)).not.toContain(email);
    const [done] = await h.rows('SELECT status, payload FROM outbox_events WHERE id = $1', [
      event.id,
    ]);
    expect(done).toEqual({ status: 'DONE', payload: {} });
  });

  it('retries a failed delivery, then gives up', async () => {
    const email = address();
    await h.post('register', { email, password: PASSWORD, fullName: 'R' }).expect(202);
    const [event] = await queued();
    const { createOutboxDispatcher } = await import('../../../src/jobs/outbox.job.js');
    const { captureLogger, testEnv } = await import('../../helpers/testApp.js');
    const { logger, output } = captureLogger();
    const failing = createOutboxDispatcher({
      db: h.workerDb,
      mailer: {
        send: async () => {
          throw Object.assign(new Error(`rejected ${email}`), { code: 'ESMTP' });
        },
      },
      tokens: h.tokens,
      env: testEnv,
      logger,
    });

    for (let attempt = 1; attempt <= 5; attempt += 1) {
      await h.admin.query('UPDATE outbox_events SET available_at = now() WHERE id = $1', [
        event.id,
      ]);
      await failing.runOnce();
    }
    const [row] = await h.rows('SELECT * FROM outbox_events WHERE id = $1', [event.id]);

    expect(row).toMatchObject({ status: 'DEAD', attempts: 5, last_error: 'ESMTP', payload: {} });
    expect(output()).not.toContain(email);
  });
});
