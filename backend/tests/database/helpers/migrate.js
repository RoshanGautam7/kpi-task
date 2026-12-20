import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const cli = path.join(path.dirname(require.resolve('prisma/package.json')), 'build', 'index.js');

/** Runs a Prisma command against `url` with the migration role; returns its output. */
export function prisma(url, ...args) {
  const result = spawnSync(process.execPath, [cli, ...args], {
    cwd: path.resolve(import.meta.dirname, '../../..'),
    env: { ...process.env, MIGRATION_DATABASE_URL: url, PRISMA_HIDE_UPDATE_MESSAGE: '1' },
    encoding: 'utf8',
  });
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

export function migrate(url) {
  const result = prisma(url, 'migrate', 'deploy');
  if (result.status !== 0) throw new Error(`Migration failed:\n${result.output}`);
  return result.output;
}
