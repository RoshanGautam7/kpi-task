// Integration tests need a real PostgreSQL. They run when INTEGRATION_DB=1 (set in
// CI, where a database service and migrations are available) and skip otherwise.
import pg from 'pg';
import { createApp } from '../../src/app.js';
import { parseEnv } from '../../src/config/env.js';
import { createLogger } from '../../src/config/logger.js';
import { createDb } from '../../src/lib/db.js';
import { createTokenService } from '../../src/lib/tokens.js';
import { createAccountService } from '../../src/modules/auth/account.service.js';
import { createAuthService } from '../../src/modules/auth/auth.service.js';
import { createTeamService } from '../../src/modules/auth/team.service.js';
import { testSettings } from '../helpers/testApp.js';

export const RUN_DB = process.env.INTEGRATION_DB === '1';

// Real database URLs come from the environment; secrets fall back to test values.
const env = RUN_DB ? parseEnv({ ...testSettings, ...process.env }) : null;

const TABLES = [
  'users',
  'user_sessions',
  'refresh_tokens',
  'email_verification_tokens',
  'password_reset_tokens',
  'invitations',
  'login_events',
  'audit_logs',
].join(', ');

export const meta = { requestId: 'test-request', ipAddress: '127.0.0.1', userAgent: 'vitest' };

export const tokenFromMail = (mail) => /#token=([A-Za-z0-9_-]+)/.exec(mail?.text ?? '')?.[1];

/** Builds the real app and services against the test database, with a fake mailer. */
export function buildIntegration() {
  const db = createDb(env.DATABASE_URL);
  const tokens = createTokenService(env);
  const mails = [];
  const mailer = { send: async (message) => void mails.push(message) };
  const service = createAuthService({ db, tokens, mailer, env });
  const account = createAccountService({ db, mailer, env });
  const team = createTeamService({ db });
  const app = createApp({
    env,
    logger: createLogger({ level: 'silent' }),
    service,
    account,
    team,
    tokens,
  });
  return { app, db, service, account, team, tokens, mails, env };
}

/**
 * An admin (wf_migrator) connection used only to reset tables between tests. The
 * admin URL is not part of the application's validated env, so it is read straight
 * from the process environment.
 */
export async function createAdmin() {
  const connectionString = process.env.TEST_ADMIN_DATABASE_URL;
  if (!connectionString) throw new Error('TEST_ADMIN_DATABASE_URL is not set');
  const client = new pg.Client({ connectionString });
  await client.connect();
  return client;
}

export const truncateAll = (admin) => admin.query(`TRUNCATE ${TABLES} RESTART IDENTITY CASCADE`);
