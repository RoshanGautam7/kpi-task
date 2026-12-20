import { describe, expect, it } from 'vitest';
import { hashPassword, needsRehash, verifyPassword } from '../../src/lib/password.js';

describe('password hashing', () => {
  it('stores a salted Argon2id hash with the required cost', async () => {
    const [first, second] = await Promise.all([
      hashPassword('correct horse battery'),
      hashPassword('correct horse battery'),
    ]);

    expect(first).toMatch(/^\$argon2id\$v=19\$m=65536,t=3,p=1\$/);
    expect(first).not.toBe(second);
    expect(first).not.toContain('correct');
  });

  it('verifies only the right password', async () => {
    const hash = await hashPassword('correct horse battery');

    await expect(verifyPassword(hash, 'correct horse battery')).resolves.toBe(true);
    await expect(verifyPassword(hash, 'correct horse batterz')).resolves.toBe(false);
    await expect(verifyPassword('not-a-hash', 'anything')).resolves.toBe(false);
  });

  it('treats equivalent Unicode forms as the same password', async () => {
    const hash = await hashPassword('café password');
    await expect(verifyPassword(hash, 'café password')).resolves.toBe(true);
  });

  // Known answer from the Argon2 reference implementation, to prove interoperability.
  it('verifies a hash made by the reference implementation', async () => {
    const reference =
      '$argon2id$v=19$m=65536,t=2,p=1$c29tZXNhbHQ$CTFhFdXPJO1aFaMaO6Mm5c8y7cJHAph8ArZWb2GRPPc';
    await expect(verifyPassword(reference, 'password')).resolves.toBe(true);
  });

  it('asks to rehash weaker settings only', async () => {
    expect(needsRehash(await hashPassword('correct horse battery'))).toBe(false);
    expect(needsRehash('$argon2id$v=19$m=4096,t=2,p=1$c29tZXNhbHQ$abcd')).toBe(true);
  });
});
