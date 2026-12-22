// Account recovery and first-run setup, for whoever can reach the server.
//
//   npm run user -- create            add a member (used for the very first account)
//   npm run user -- unlock <username>  unlock when nobody else is able to
//
// Details are read from prompts, so passwords never land in shell history.
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import dotenv from 'dotenv';
import { parseEnv } from '../src/config/env.js';
import { createDb } from '../src/lib/db.js';
import { AppError } from '../src/lib/errors.js';
import { authRepository as repo } from '../src/modules/auth/auth.repository.js';
import { schemas } from '../src/modules/auth/auth.validator.js';
import { createTeamService } from '../src/modules/auth/team.service.js';

dotenv.config({ quiet: true });

const USAGE = 'Usage: npm run user -- create | unlock <username>';
const meta = { requestId: 'cli', ipAddress: null, userAgent: 'cli' };

let hidden = false;
const output = new Writable({
  write(chunk, encoding, callback) {
    if (!hidden) process.stdout.write(chunk, encoding);
    callback();
  },
});

async function askAll() {
  const reader = createInterface({
    input: process.stdin,
    output,
    terminal: Boolean(process.stdin.isTTY),
  });
  const lines = reader[Symbol.asyncIterator]();
  const ask = async (label, secret = false) => {
    process.stdout.write(`${label}: `);
    hidden = secret;
    const { value = '' } = await lines.next();
    hidden = false;
    if (secret) process.stdout.write('\n');
    return value;
  };
  try {
    return {
      fullName: await ask('Full name'),
      username: await ask('Username'),
      email: await ask('Email'),
      password: await ask('Password (at least 10 characters)', true),
    };
  } finally {
    reader.close();
  }
}

async function run([command, username], db) {
  if (command === 'create') {
    const parsed = schemas.addMember.body.safeParse(await askAll());
    if (!parsed.success) {
      for (const issue of parsed.error.issues) console.error(`${issue.path}: ${issue.message}`);
      return 1;
    }
    const member = await createTeamService({ db }).addMember(null, parsed.data, meta);
    console.log(`Created ${member.username} (${member.email}).`);
    return 0;
  }

  if (command === 'unlock' && username) {
    const found = await db.transaction(async (tx) => {
      const user = await repo.findUserByUsername(tx, username.trim().toLowerCase());
      if (!user) return null;
      await repo.updateUser(tx, user.id, { failedLoginCount: 0, lockedAt: null });
      await repo.audit(tx, {
        userId: null,
        action: 'team.member_unlocked',
        targetId: user.id,
        meta,
      });
      return user;
    });
    if (!found) {
      console.error(`No account has the username "${username}".`);
      return 1;
    }
    console.log(`Unlocked ${found.username}.`);
    return 0;
  }

  console.error(USAGE);
  return 1;
}

const env = parseEnv(process.env);
const db = createDb(env.DATABASE_URL);
try {
  process.exitCode = await run(process.argv.slice(2), db);
} catch (error) {
  if (!(error instanceof AppError)) throw error;
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await db.disconnect();
}
