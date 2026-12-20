import { describe, expect, it } from 'vitest';
import { EnvError, parseEnv } from '../../src/config/env.js';

const secrets = {
  JWT_ACCESS_SECRET: 'a'.repeat(40),
  REFRESH_TOKEN_PEPPER: 'b'.repeat(40),
  CSRF_SECRET: 'c'.repeat(40),
  MAIL_ENCRYPTION_KEY: 'd'.repeat(40),
};
const valid = {
  ...secrets,
  NODE_ENV: 'development',
  DATABASE_URL: 'postgresql://workflow:abc123@127.0.0.1:5433/workflow_dev',
  WORKER_DATABASE_URL: 'postgresql://worker:abc123@127.0.0.1:5433/workflow_dev',
  FRONTEND_URL: 'http://localhost:5173',
};
const production = {
  ...secrets,
  NODE_ENV: 'production',
  DATABASE_URL: 'postgresql://workflow:Zk8vQ2mN7xLp4RtY@127.0.0.1:5432/workflow',
  WORKER_DATABASE_URL: 'postgresql://worker:Hs3dW9qB5nCv1JkM@127.0.0.1:5432/workflow',
  FRONTEND_URL: 'https://crm.test',
  MAIL_TRANSPORT: 'smtp',
  SMTP_URL: 'smtps://user:pass@mail.crm.test',
};

describe('parseEnv', () => {
  it('applies defaults to a valid configuration', () => {
    expect(parseEnv(valid)).toMatchObject({ PORT: 4000, LOG_LEVEL: 'info' });
  });

  it.each(['NODE_ENV', 'DATABASE_URL', 'FRONTEND_URL'])('requires %s', (name) => {
    expect(() => parseEnv({ ...valid, [name]: undefined })).toThrow(name);
  });

  it.each([
    ['PORT', 'abc'],
    ['PORT', '70000'],
    ['NODE_ENV', 'staging'],
    ['DATABASE_URL', 'mysql://u:p@localhost/db'],
    ['FRONTEND_URL', 'http://localhost:5173/app'],
    ['FRONTEND_URL', '*'],
    ['LOG_LEVEL', 'loud'],
  ])('rejects %s=%s', (name, value) => {
    expect(() => parseEnv({ ...valid, [name]: value })).toThrow(EnvError);
  });

  it('accepts a strong production configuration', () => {
    expect(parseEnv(production).NODE_ENV).toBe('production');
  });

  it.each(['change-me', 'short1', 'password-password-password', ''])(
    'rejects the production database password "%s"',
    (password) => {
      const DATABASE_URL = `postgresql://workflow:${password}@127.0.0.1/workflow`;
      expect(() => parseEnv({ ...production, DATABASE_URL })).toThrow('DATABASE_URL');
    },
  );

  it('requires https for the production frontend', () => {
    expect(() => parseEnv({ ...production, FRONTEND_URL: 'http://crm.test' })).toThrow('https');
  });

  it.each([
    { DATABASE_URL: 'not-a-url-leakme' },
    { DATABASE_URL: 'postgresql://user:leakme@[broken/db' },
    { DATABASE_URL: undefined },
    { FRONTEND_URL: 'not-a-url-leakme' },
    { FRONTEND_URL: undefined },
  ])('reports malformed production input safely: %o', (override) => {
    let error;
    try {
      parseEnv({ ...production, ...override });
    } catch (caught) {
      error = caught;
    }

    expect(error).toBeInstanceOf(EnvError);
    expect(error.message).toContain(Object.keys(override)[0]);
    expect(error.message).not.toContain('leakme');
  });

  it.each([...Object.keys(secrets), 'WORKER_DATABASE_URL'])('requires %s', (name) => {
    expect(() => parseEnv({ ...valid, [name]: undefined })).toThrow(name);
  });

  it.each(Object.keys(secrets))('rejects a short or example %s', (name) => {
    expect(() => parseEnv({ ...valid, [name]: 'short' })).toThrow(name);
    const example = `change-me-${'x'.repeat(40)}`;
    expect(() => parseEnv({ ...production, [name]: example })).toThrow(name);
  });

  it('requires the secrets to differ', () => {
    expect(() => parseEnv({ ...valid, CSRF_SECRET: valid.JWT_ACCESS_SECRET })).toThrow('different');
  });

  it('requires real mail delivery in production', () => {
    expect(() => parseEnv({ ...production, MAIL_TRANSPORT: 'file' })).toThrow('MAIL_TRANSPORT');
    expect(() => parseEnv({ ...production, SMTP_URL: undefined })).toThrow('SMTP_URL');
  });

  it('never repeats a value in the error message', () => {
    const DATABASE_URL = 'postgresql://workflow:leakme@127.0.0.1/workflow';
    expect(() => parseEnv({ ...production, DATABASE_URL })).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining('leakme') }),
    );
  });
});
