// Argon2id, stored in the standard PHC format.
import { randomBytes } from 'node:crypto';
import { hash, verify } from '@node-rs/argon2';

// The library's default algorithm is Argon2id; a test checks the stored prefix.
const CURRENT = { memoryCost: 65536, timeCost: 3, parallelism: 1 };
const PARAMETERS = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$/;

export function hashPassword(password) {
  return hash(password.normalize('NFKC'), CURRENT);
}

export async function verifyPassword(stored, password) {
  if (!PARAMETERS.test(stored)) return false;
  try {
    return await verify(stored, password.normalize('NFKC'));
  } catch {
    // A damaged hash matches nothing.
    return false;
  }
}

/** True when the stored hash uses weaker or older settings than the current ones. */
export function needsRehash(stored) {
  const match = PARAMETERS.exec(stored);
  if (!match) return true;
  const [, memory, time, parallelism] = match.map(Number);
  return (
    memory !== CURRENT.memoryCost ||
    time !== CURRENT.timeCost ||
    parallelism !== CURRENT.parallelism
  );
}

// Compared against when no account exists, so both cases take the same time.
let dummy;
export async function verifyAgainstDummy(password) {
  dummy ??= hashPassword(randomBytes(32).toString('hex'));
  await verifyPassword(await dummy, password);
  return false;
}
