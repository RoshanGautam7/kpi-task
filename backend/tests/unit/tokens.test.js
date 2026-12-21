import { describe, expect, it } from 'vitest';
import { createTokenService, safeEqual } from '../../src/lib/tokens.js';
import { testSettings } from '../helpers/testApp.js';

const tokens = createTokenService(testSettings);

describe('access tokens', () => {
  it('round-trips the identity it signed', async () => {
    const jwt = await tokens.signAccess({ userId: 'u-1', sessionId: 's-1' });
    expect(await tokens.verifyAccess(jwt)).toEqual({ userId: 'u-1', sessionId: 's-1' });
  });

  it('rejects a tampered or foreign token', async () => {
    const jwt = await tokens.signAccess({ userId: 'u-1', sessionId: 's-1' });
    expect(await tokens.verifyAccess(`${jwt}x`)).toBeNull();
    expect(await tokens.verifyAccess('not.a.jwt')).toBeNull();

    const other = createTokenService({ ...testSettings, JWT_ACCESS_SECRET: 'z'.repeat(40) });
    expect(await other.verifyAccess(jwt)).toBeNull();
  });
});

describe('CSRF tokens', () => {
  it('accepts only the token it issued for that session', () => {
    const csrf = tokens.createCsrf('s-1');
    expect(tokens.verifyCsrf(csrf, 's-1')).toBe(true);
    expect(tokens.verifyCsrf(csrf, 's-2')).toBe(false);
    expect(tokens.verifyCsrf('forged.value', 's-1')).toBe(false);
    expect(tokens.verifyCsrf(`${csrf}.extra`, 's-1')).toBe(false);
  });
});

describe('hashing and sealing', () => {
  it('hashes tokens deterministically and keeps the raw value out', () => {
    const hash = tokens.hash('secret-token');
    expect(hash).toBe(tokens.hash('secret-token'));
    expect(hash).not.toContain('secret-token');
    expect(tokens.hash('other')).not.toBe(hash);
  });

  it('hashes emails stably', () => {
    expect(tokens.hashEmail('a@b.test')).toBe(tokens.hashEmail('a@b.test'));
    expect(tokens.hashEmail('a@b.test')).not.toBe(tokens.hashEmail('c@d.test'));
  });

  it('seals and reopens a value, and refuses a tampered envelope', () => {
    const sealed = tokens.seal({ to: 'a@b.test', token: 'x' });
    expect(tokens.open(sealed)).toEqual({ to: 'a@b.test', token: 'x' });
    expect(() => tokens.open(`${sealed}AA`)).toThrow();
  });

  it('produces unique random tokens', () => {
    expect(tokens.random()).not.toBe(tokens.random());
  });
});

describe('safeEqual', () => {
  it('compares by value and length only', () => {
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    expect(safeEqual('abc', 'abcd')).toBe(false);
  });
});
