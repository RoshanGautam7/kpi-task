// Vitest loads itself twice, and every suite fails, when the Windows working
// directory has a lower-case drive letter. Start it from the canonical path.
import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import process from 'node:process';

const cwd = realpathSync.native(process.cwd());
const require = createRequire(path.join(cwd, 'package.json'));
const bin = path.join(path.dirname(require.resolve('vitest/package.json')), 'vitest.mjs');

const result = spawnSync(process.execPath, [bin, ...process.argv.slice(2)], {
  cwd,
  stdio: 'inherit',
});
process.exit(result.status ?? 1);
