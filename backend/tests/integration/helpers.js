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
import { createWorkServices } from '../../src/modules/work/index.js';
import { testSettings } from '../helpers/testApp.js';

export const RUN_DB = process.env.INTEGRATION_DB === '1';

// Real database URLs come from the environment; secrets fall back to test values.
const env = RUN_DB ? parseEnv({ ...testSettings, ...process.env }) : null;

const TABLES = [
  'users',
  'user_sessions',
  'refresh_tokens',
  'login_events',
  'audit_logs',
  'projects',
  'tasks',
].join(', ');

export const meta = { requestId: 'test-request', ipAddress: '127.0.0.1', userAgent: 'vitest' };

export const founder = {
  email: 'founder@team.test',
  username: 'founder',
  password: 'bootstrap-pass-9',
  fullName: 'Founder',
};
export const mate = {
  email: 'mate@team.test',
  username: 'mate',
  password: 'teammate-pass-1',
  fullName: 'Team Mate',
};

/** Builds the real app and services against the test database. */
export function buildIntegration() {
  const db = createDb(env.DATABASE_URL);
  const tokens = createTokenService(env);
  const service = createAuthService({ db, tokens });
  const account = createAccountService({ db });
  const team = createTeamService({ db });
  const work = createWorkServices({ db });
  const app = createApp({
    env,
    logger: createLogger({ level: 'silent' }),
    service,
    account,
    team,
    tokens,
    work,
  });
  const signIn = ({ username, password }) =>
    service.login({ identifier: username, password }, meta);
  return { app, db, service, account, team, work, tokens, env, signIn };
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
