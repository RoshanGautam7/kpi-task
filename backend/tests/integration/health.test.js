import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildApp } from '../helpers/testApp.js';

const unreachable = async () => {
  throw new Error('connect ECONNREFUSED 127.0.0.1:5433');
};

describe('health endpoints', () => {
  it('reports liveness', async () => {
    const response = await request(buildApp().app).get('/healthz');

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({ status: 'ok', app: 'WorkFlow CRM' });
  });

  it('reports readiness when the database answers', async () => {
    const response = await request(buildApp().app).get('/readyz');

    expect(response.status).toBe(200);
    expect(response.body.data.checks.database).toBe('up');
  });

  it('returns 503 without leaking details when the database is down', async () => {
    const { app, output } = buildApp({ ping: unreachable });
    const response = await request(app).get('/readyz');

    expect(response.status).toBe(503);
    expect(response.body.code).toBe('NOT_READY');
    expect(response.text).not.toContain('ECONNREFUSED');
    expect(output()).toContain('ECONNREFUSED');
  });

  it('stays live when the database is down', async () => {
    const response = await request(buildApp({ ping: unreachable }).app).get('/healthz');
    expect(response.status).toBe(200);
  });
});
