import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildApp, captureLogger } from '../helpers/testApp.js';

describe('log redaction', () => {
  it('removes secrets at every supported depth', () => {
    const { logger, output } = captureLogger();
    logger.info(
      {
        password: 'S1',
        body: { newPassword: 'S2', refreshToken: 'S3' },
        context: { session: { accessToken: 'S4' } },
        headers: { authorization: 'S5', cookie: 'S6', 'x-csrf-token': 'S7' },
        req: { headers: { authorization: 'S8', 'set-cookie': 'S9' } },
        DATABASE_URL: 'S10',
      },
      'event',
    );

    expect(output()).toContain('[redacted]');
    expect(output()).not.toMatch(/"S\d+"/);
  });

  it('keeps headers, bodies and query strings out of request logs', async () => {
    const { app, output } = buildApp();
    await request(app)
      .post('/missing?token=query-secret')
      .set('Authorization', 'Bearer header-secret')
      .set('Cookie', 'refresh=cookie-secret')
      .send({ password: 'body-secret' });

    expect(output()).toContain('"path":"/missing"');
    expect(output()).not.toMatch(/(query|header|cookie|body)-secret/);
  });

  it('does not log the raw body when JSON is invalid', async () => {
    const { app, output } = buildApp();
    await request(app)
      .post('/missing')
      .set('Content-Type', 'application/json')
      .send('{"password":"broken-secret"');

    expect(output()).not.toContain('broken-secret');
  });
});
