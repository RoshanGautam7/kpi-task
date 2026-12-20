// The real application against a real database: restricted role for requests,
// worker role for mail, and an in-memory mailbox.
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { inject } from 'vitest';
import { createApp } from '../../../src/app.js';
import { createOutboxDispatcher } from '../../../src/jobs/outbox.job.js';
import { CSRF_COOKIE, REFRESH_COOKIE } from '../../../src/lib/cookies.js';
import { createDb, createWorkerDb } from '../../../src/lib/db.js';
import { createTokenService } from '../../../src/lib/tokens.js';
import { captureLogger, testEnv } from '../../helpers/testApp.js';
import { connectAdmin } from '../helpers/db.js';

export const PASSWORD = 'correct horse battery staple';
const many = [10_000, 60_000];
const NO_LIMITS = Object.fromEntries(
  [
    'register',
    'login',
    'forgotPassword',
    'resendVerification',
    'token',
    'refresh',
    'changePassword',
  ].map((name) => [name, { ip: many, [name === 'changePassword' ? 'user' : 'account']: many }]),
);

export async function createHarness({ limits = NO_LIMITS } = {}) {
  const db = createDb(inject('testUrl'));
  const workerDb = createWorkerDb(inject('workerUrl'));
  const admin = await connectAdmin();
  const { logger, output } = captureLogger();
  const tokens = createTokenService(testEnv);
  let offset = 0;
  const clock = () => new Date(Date.now() + offset);
  const app = createApp({ env: testEnv, db, logger, limits, clock });

  const mail = [];
  const mailer = { send: async (message) => void mail.push(message) };
  const outbox = createOutboxDispatcher({ db: workerDb, mailer, tokens, env: testEnv, logger });

  const post = (path, body = {}) =>
    request(app).post(`/api/v1/auth/${path}`).set('Origin', testEnv.FRONTEND_URL).send(body);

  /** Sends all queued mail and returns what reached this address. */
  async function mailFor(email) {
    while ((await outbox.runOnce()) > 0);
    return mail.filter((message) => message.to === email);
  }

  const tokenFrom = (message) => /#token=([A-Za-z0-9_-]+)/.exec(message.text)?.[1];

  async function register(email = `${randomUUID()}@auth.test`, password = PASSWORD) {
    await post('register', { email, password, fullName: 'Test Person' }).expect(202);
    const [message] = await mailFor(email);
    return { email, password, verifyToken: tokenFrom(message) };
  }

  function session(response) {
    const cookies = Object.fromEntries(
      (response.headers['set-cookie'] ?? []).map((line) => {
        const [pair] = line.split(';');
        const at = pair.indexOf('=');
        return [pair.slice(0, at), { value: pair.slice(at + 1), line }];
      }),
    );
    return {
      ...response.body.data,
      cookies,
      refresh: cookies[REFRESH_COOKIE]?.value,
      csrf: cookies[CSRF_COOKIE]?.value,
    };
  }

  async function login(email, password = PASSWORD, userAgent = 'test-browser') {
    const response = await post('login', { email, password })
      .set('User-Agent', userAgent)
      .expect(200);
    return session(response);
  }

  /** A cookie-authenticated call, as the browser would make it. */
  const withCookies = (
    path,
    { refresh, csrf },
    { header = csrf, userAgent = 'test-browser' } = {},
  ) => {
    const call = post(path)
      .set('Cookie', `${REFRESH_COOKIE}=${refresh}; ${CSRF_COOKIE}=${csrf}`)
      .set('User-Agent', userAgent);
    return header ? call.set('X-CSRF-Token', header) : call;
  };

  const me = (accessToken) =>
    request(app).get('/api/v1/users/me').set('Authorization', `Bearer ${accessToken}`);

  const rows = async (sql, values) => (await admin.query(sql, values)).rows;

  return {
    app,
    db,
    admin,
    outbox,
    mail,
    workerDb,
    tokens,
    logs: output,
    post,
    mailFor,
    tokenFrom,
    register,
    login,
    session,
    withCookies,
    me,
    rows,
    advance(ms) {
      offset += ms;
    },
    resetClock() {
      offset = 0;
    },
    async close() {
      await Promise.all([db.disconnect(), workerDb.disconnect(), admin.end()]);
    },
  };
}
