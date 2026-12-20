// Each run builds a new database from the migrations and removes only that database.
import { randomBytes } from 'node:crypto';
import dotenv from 'dotenv';
import pg from 'pg';
import { migrate } from './helpers/migrate.js';

dotenv.config({ quiet: true });

export default async function setup(project) {
  for (const name of ['TEST_ADMIN_DATABASE_URL', 'TEST_DATABASE_URL', 'WORKER_DATABASE_URL']) {
    if (!process.env[name]) throw new Error(`${name} is required. Run npm run db:setup.`);
  }
  const database = `wf_run_${randomBytes(6).toString('hex')}`;
  const onDatabase = (value) => {
    const url = new URL(value);
    url.pathname = `/${database}`;
    return url.href;
  };

  const server = new URL(process.env.TEST_ADMIN_DATABASE_URL);
  server.pathname = '/postgres';
  const run = async (sql) => {
    const client = new pg.Client({ connectionString: server.href });
    await client.connect();
    try {
      await client.query(sql);
    } finally {
      await client.end();
    }
  };
  const drop = () => run(`DROP DATABASE IF EXISTS ${database} WITH (FORCE)`);

  await run(`CREATE DATABASE ${database}`);
  const adminUrl = onDatabase(process.env.TEST_ADMIN_DATABASE_URL);
  try {
    migrate(adminUrl);
  } catch (error) {
    await drop();
    throw error;
  }
  project.provide('adminUrl', adminUrl);
  project.provide('testUrl', onDatabase(process.env.TEST_DATABASE_URL));
  project.provide('workerUrl', onDatabase(process.env.WORKER_DATABASE_URL));
  return drop;
}
