import { Writable } from 'node:stream';
import { createApp } from '../../src/app.js';
import { parseEnv } from '../../src/config/env.js';
import { createLogger } from '../../src/config/logger.js';
import { createTokenService } from '../../src/lib/tokens.js';

export const testSettings = {
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://user:unused@127.0.0.1:5433/unused',
  WORKER_DATABASE_URL: 'postgresql://worker:unused@127.0.0.1:5433/unused',
  FRONTEND_URL: 'http://localhost:5173',
  JWT_ACCESS_SECRET: 'test-access-0123456789-0123456789',
  REFRESH_TOKEN_PEPPER: 'test-pepper-0123456789-0123456789',
  CSRF_SECRET: 'test-csrf-0123456789-0123456789-01',
  MAIL_ENCRYPTION_KEY: 'test-mail-0123456789-0123456789-01',
};

export const testEnv = parseEnv(testSettings);

export function captureLogger() {
  const lines = [];
  const destination = new Writable({
    write(chunk, _encoding, callback) {
      lines.push(chunk.toString());
      callback();
    },
  });
  return {
    logger: createLogger({ level: 'trace', destination }),
    output: () => lines.join(''),
  };
}

export function buildApp({ service = {}, account = {}, team = {} } = {}) {
  const capture = captureLogger();
  const tokens = createTokenService(testEnv);
  const app = createApp({ env: testEnv, logger: capture.logger, service, account, team, tokens });
  return { app, ...capture };
}
