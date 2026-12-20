import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { errorHandler } from '../../src/middleware/errorHandler.js';
import { validate } from '../../src/middleware/validate.js';
import { buildApp, testEnv } from '../helpers/testApp.js';

describe('safe error responses', () => {
  it('returns the error envelope for an unknown route', async () => {
    const response = await request(buildApp().app).get('/nope');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      message: 'Route not found',
      code: 'NOT_FOUND',
      errors: [],
      requestId: response.headers['x-request-id'],
    });
  });

  it('rejects invalid JSON', async () => {
    const response = await request(buildApp().app)
      .post('/missing')
      .set('Content-Type', 'application/json')
      .send('{"broken"');

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('INVALID_JSON');
  });

  it('rejects an oversized body', async () => {
    const response = await request(buildApp().app)
      .post('/missing')
      .send({ value: 'x'.repeat(101 * 1024) });

    expect(response.status).toBe(413);
    expect(response.body.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('hides internal error details', async () => {
    const app = express();
    app.get('/boom', async () => {
      throw new Error('relation "users" does not exist');
    });
    app.use(errorHandler);

    const response = await request(app).get('/boom');

    expect(response.status).toBe(500);
    expect(response.body.code).toBe('INTERNAL_ERROR');
    expect(response.text).not.toMatch(/relation|users|stack| at /);
  });
});

describe('validate middleware', () => {
  const app = express();
  app.use(express.json());
  app.post('/items', validate({ body: z.strictObject({ name: z.string().min(1) }) }), (req, res) =>
    res.json(req.validated.body),
  );
  app.use(errorHandler);

  it('passes parsed data on', async () => {
    const response = await request(app).post('/items').send({ name: 'A' });
    expect(response.body).toEqual({ name: 'A' });
  });

  it.each([{}, { name: '' }, { name: 'A', isPlatformAdmin: true }])('rejects %o', async (body) => {
    const response = await request(app).post('/items').send(body);

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('VALIDATION_ERROR');
    expect(response.body.errors.length).toBeGreaterThan(0);
  });
});

describe('headers and CORS', () => {
  it('sets security headers and hides the framework', async () => {
    const { headers } = await request(buildApp().app).get('/missing');

    expect(headers['content-security-policy']).toBeDefined();
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['x-powered-by']).toBeUndefined();
  });

  it('allows only the configured origin', async () => {
    const { app } = buildApp();
    const allowed = await request(app).get('/missing').set('Origin', testEnv.FRONTEND_URL);
    const foreign = await request(app).get('/missing').set('Origin', 'https://evil.test');

    expect(allowed.headers['access-control-allow-origin']).toBe(testEnv.FRONTEND_URL);
    expect(foreign.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('ignores a client-supplied request ID', async () => {
    const response = await request(buildApp().app).get('/missing').set('X-Request-Id', 'forged');
    expect(response.headers['x-request-id']).not.toBe('forged');
  });
});
