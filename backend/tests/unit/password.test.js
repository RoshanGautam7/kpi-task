import { describe, expect, it } from 'vitest';
import {
  hashPassword,
  needsRehash,
  verifyAgainstDummy,
  verifyPassword,
} from '../../src/lib/password.js';

describe('password hashing', () => {
  it('produces an Argon2id PHC string', async () => {
    const hash = await hashPassword('correct horse battery');
    expect(hash).toMatch(/^\$argon2id\$v=19\$m=65536,t=3,p=1\$/);
  });

  it('verifies the right password and rejects the wrong one', async () => {
    const hash = await hashPassword('correct horse battery');
    expect(await verifyPassword(hash, 'correct horse battery')).toBe(true);
    expect(await verifyPassword(hash, 'wrong horse battery')).toBe(false);
  });

  it('normalises unicode so equivalent passwords match', async () => {
    const hash = await hashPassword('passe\u0301'); // e + combining acute
    expect(await verifyPassword(hash, 'pass\u00e9')).toBe(true); // precomposed é
  });

  it('treats a damaged hash as matching nothing', async () => {
    expect(await verifyPassword('not-a-hash', 'anything')).toBe(false);
  });

  it('flags only hashes with weaker parameters for rehash', async () => {
    expect(needsRehash(await hashPassword('x'))).toBe(false);
    expect(needsRehash('$argon2id$v=19$m=4096,t=2,p=1$abc$def')).toBe(true);
    expect(needsRehash('garbage')).toBe(true);
  });

  it('always reports no match for the dummy comparison', async () => {
    expect(await verifyAgainstDummy('whatever')).toBe(false);
  });
});
