// Creates the database roles, gives the application database to wf_migrator and applies
// migrations. Safe to rerun. Never drops or resets anything.
//
// Local: `npm run db:setup` (superuser password from ../.env, writes backend/.env).
// Elsewhere: set DB_SUPERUSER_URL and the role URLs in the environment.
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import pg from 'pg';
import { SECRET_NAMES } from '../src/config/env.js';

const backend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envFile = path.join(backend, '.env');
const rootEnvFile = path.join(backend, '..', '.env');
dotenv.config({ path: envFile, quiet: true });

const production = process.env.NODE_ENV === 'production';
const LOCAL_HOSTS = ['127.0.0.1', 'localhost', '[::1]'];

function superuserUrl() {
  if (process.env.DB_SUPERUSER_URL) return new URL(process.env.DB_SUPERUSER_URL);
  const password = existsSync(rootEnvFile)
    ? dotenv.parse(readFileSync(rootEnvFile)).POSTGRES_PASSWORD
    : undefined;
  if (!password) throw new Error('Set POSTGRES_PASSWORD in .env, or DB_SUPERUSER_URL.');
  const url = new URL('postgresql://workflow@127.0.0.1:5433/postgres');
  url.password = password;
  return url;
}

const admin = superuserUrl();
if (!LOCAL_HOSTS.includes(admin.hostname) && !process.argv.includes('--allow-remote')) {
  throw new Error('Refusing to change a non-local database without --allow-remote.');
}

const database = process.env.DB_NAME ?? 'workflow_dev';

// Keeps an existing password for the role; otherwise generates one.
function roleUrl(variable, role, name = database) {
  const existing = process.env[variable] ? new URL(process.env[variable]) : null;
  if (existing?.username === role) return existing;
  if (production) throw new Error(`Set ${variable} for role ${role}.`);
  const url = new URL(admin.href);
  url.username = role;
  url.password = randomBytes(24).toString('hex');
  url.pathname = `/${name}`;
  return url;
}

const urls = {
  DATABASE_URL: roleUrl('DATABASE_URL', 'wf_app'),
  MIGRATION_DATABASE_URL: roleUrl('MIGRATION_DATABASE_URL', 'wf_migrator'),
  WORKER_DATABASE_URL: roleUrl('WORKER_DATABASE_URL', 'wf_worker'),
  ...(!production && {
    TEST_DATABASE_URL: roleUrl('TEST_DATABASE_URL', 'wf_test', 'workflow_test'),
    TEST_ADMIN_DATABASE_URL: roleUrl('TEST_ADMIN_DATABASE_URL', 'wf_migrator', 'workflow_test'),
  }),
};
// One role has one password.
if (urls.TEST_ADMIN_DATABASE_URL) {
  urls.TEST_ADMIN_DATABASE_URL.password = urls.MIGRATION_DATABASE_URL.password;
}

function saveEnv() {
  if (!existsSync(envFile)) return;
  let text = readFileSync(envFile, 'utf8');
  const set = (name, value) => {
    const line = `${name}=${value}`;
    const pattern = new RegExp(`^${name}=.*$`, 'm');
    text = pattern.test(text) ? text.replace(pattern, line) : `${text.trimEnd()}\n${line}\n`;
  };
  for (const [name, url] of Object.entries(urls)) set(name, url.href);
  // Development secrets are generated once; existing real values are kept.
  if (!production) {
    for (const name of SECRET_NAMES) {
      const current = dotenv.parse(text)[name];
      if (!current || current.startsWith('change-me')) set(name, randomBytes(32).toString('hex'));
    }
  }
  writeFileSync(envFile, text);
}

const client = new pg.Client({ connectionString: admin.href });
await client.connect();
try {
  const sql = (file) => readFileSync(path.join(backend, 'database', file), 'utf8');
  await client.query(sql('roles.sql'));
  if (!production) await client.query(sql('roles.dev.sql'));

  for (const url of Object.values(urls)) {
    const role = client.escapeIdentifier(url.username);
    const password = decodeURIComponent(url.password);
    if (password) {
      await client.query(`ALTER ROLE ${role} PASSWORD ${client.escapeLiteral(password)}`);
    }
  }

  const found = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [database]);
  const name = client.escapeIdentifier(database);
  if (found.rowCount === 0) await client.query(`CREATE DATABASE ${name} OWNER wf_migrator`);
  else await client.query(`ALTER DATABASE ${name} OWNER TO wf_migrator`);
} finally {
  await client.end();
}
saveEnv();
console.log(`Roles ready. Applying migrations to ${database}.`);

const require = createRequire(path.join(backend, 'package.json'));
const prisma = path.join(path.dirname(require.resolve('prisma/package.json')), 'build', 'index.js');
const result = spawnSync(process.execPath, [prisma, 'migrate', 'deploy'], {
  cwd: backend,
  stdio: 'inherit',
  env: { ...process.env, MIGRATION_DATABASE_URL: urls.MIGRATION_DATABASE_URL.href },
});
process.exit(result.status ?? 1);
