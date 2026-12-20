// Temporary crash reproduction. Usage: node .stress.mjs prisma|argon|jose|app <rounds>
import { randomUUID } from 'node:crypto';
import setup from './tests/database/setup.js';

const [mode, rounds = '300'] = process.argv.slice(2);
const provided = {};
const drop = await setup({ provide: (k, v) => (provided[k] = v) });
const { createDb } = await import('./src/lib/db.js');
const { createTokenService } = await import('./src/lib/tokens.js');
const { testEnv } = await import('./tests/helpers/testApp.js');
const db = createDb(provided.testUrl);
const tokens = createTokenService(testEnv);
let done = 0;
try {
  if (mode === 'prisma') {
    for (; done < Number(rounds); done += 1) {
      await Promise.all(
        [1, 2, 3].map(() =>
          db.transaction(async (tx) => {
            await tx.$queryRaw`SELECT 1`;
            const user = await tx.user.create({
              data: { email: `${randomUUID()}@s.test`, passwordHash: 'x', fullName: 's' },
            });
            await tx.user.findUnique({ where: { id: user.id } });
            await tx.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
          }),
        ),
      );
    }
  } else if (mode === 'argon') {
    const { hashPassword } = await import('./src/lib/password.js');
    for (; done < Number(rounds); done += 1) await hashPassword('a long passphrase');
  } else if (mode === 'jose') {
    for (; done < Number(rounds) * 20; done += 1) {
      await tokens.verifyAccess(await tokens.signAccess({ userId: 'u', sessionId: 's' }));
    }
  } else if (mode === 'http' || mode === 'supertest') {
    const { createApp } = await import('./src/app.js');
    const { createLogger } = await import('./src/config/logger.js');
    const { default: request } = await import('supertest');
    const many = { ip: [1e6, 60000], account: [1e6, 60000] };
    const limits = Object.fromEntries(
      ['register', 'login', 'forgotPassword', 'resendVerification', 'token', 'refresh'].map((n) => [n, many]),
    );
    const app = createApp({ env: testEnv, db, logger: createLogger({ level: 'silent' }), limits });
    const server = app.listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
    const base = `http://127.0.0.1:${server.address().port}/api/v1/auth`;
    const email = `${randomUUID()}@s.test`;
    const body = { email, password: 'a long passphrase' };
    const send = async (path, data, headers = {}) => {
      if (mode === 'supertest') {
        const r = await request(app).post(`/api/v1/auth/${path}`).set('Origin', testEnv.FRONTEND_URL).set(headers).send(data);
        return { status: r.status, cookies: r.headers['set-cookie'] ?? [] };
      }
      const r = await fetch(`${base}/${path}`, {
        method: 'POST',
        headers: { Origin: testEnv.FRONTEND_URL, 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(data),
      });
      await r.arrayBuffer();
      return { status: r.status, cookies: r.headers.getSetCookie() };
    };
    await send('register', { ...body, fullName: 's' });
    for (; done < Number(rounds); done += 1) {
      const { cookies } = await send('login', body);
      const pairs = cookies.map((c) => c.split(';')[0]);
      const csrf = pairs[1].slice(pairs[1].indexOf('=') + 1);
      const results = await Promise.all(
        [1, 2, 3].map(() => send('refresh', {}, { Cookie: pairs.join('; '), 'X-CSRF-Token': csrf, 'User-Agent': 's' })),
      );
      if (!results.some((r) => r.status === 200)) throw new Error('refresh failed');
    }
    server.close();
  } else {
    const { createAuthService } = await import('./src/modules/auth/auth.service.js');
    const auth = createAuthService({ db, tokens });
    const meta = { requestId: randomUUID(), ipAddress: '127.0.0.1', userAgent: 's' };
    const email = `${randomUUID()}@s.test`;
    await auth.register({ email, password: 'a long passphrase', fullName: 's' }, meta);
    for (; done < Number(rounds); done += 1) {
      const a = await auth.login({ email, password: 'a long passphrase' }, meta);
      await auth.identifyAccess(a.accessToken);
      await auth.refresh(a, meta);
    }
  }
  console.log(`${mode} ok ${done}`);
} finally {
  await db.disconnect();
  await drop();
}
