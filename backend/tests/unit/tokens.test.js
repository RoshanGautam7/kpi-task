import { SignJWT, UnsecuredJWT } from 'jose';
import { describe, expect, it } from 'vitest';
import { createTokenService } from '../../src/lib/tokens.js';
import { testEnv } from '../helpers/testApp.js';

const tokens = createTokenService(testEnv);
const identity = { userId: 'user-1', sessionId: 'session-1' };
const key = (value) => new TextEncoder().encode(value);

const forge = ({ secret = testEnv.JWT_ACCESS_SECRET, alg = 'HS256', ...claims } = {}) =>
  new SignJWT({ sid: 'session-1' })
    .setProtectedHeader({ alg })
    .setSubject('user-1')
    .setIssuer(claims.iss ?? 'workflow-crm')
    .setAudience(claims.aud ?? 'workflow-crm-api')
    .setExpirationTime(claims.exp ?? '5m')
    .sign(key(secret));

describe('access tokens', () => {
  it('round-trips the user and session and lasts ten minutes', async () => {
    const token = await tokens.signAccess(identity);
    await expect(tokens.verifyAccess(token)).resolves.toEqual(identity);

    const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url'));
    expect(claims.exp - claims.iat).toBe(600);
    expect(Object.keys(claims).sort()).toEqual(['aud', 'exp', 'iat', 'iss', 'sid', 'sub']);
  });

  it.each([
    ['another secret', { secret: 'x'.repeat(40) }],
    ['another algorithm', { alg: 'HS512', secret: 'x'.repeat(64) }],
    ['another issuer', { iss: 'someone' }],
    ['another audience', { aud: 'someone' }],
    ['an expired token', { exp: Math.floor(Date.now() / 1000) - 60 }],
  ])('rejects %s', async (_name, options) => {
    await expect(tokens.verifyAccess(await forge(options))).resolves.toBeNull();
  });

  it('rejects unsigned, tampered and malformed tokens', async () => {
    const unsigned = new UnsecuredJWT({ sid: 's', sub: 'u' }).setExpirationTime('5m').encode();
    const [header, , signature] = (await forge()).split('.');
    const tampered = `${header}.${Buffer.from('{"sub":"admin"}').toString('base64url')}.${signature}`;
    for (const token of [unsigned, tampered, 'nonsense', '']) {
      await expect(tokens.verifyAccess(token)).resolves.toBeNull();
    }
  });
});

describe('random and hashed tokens', () => {
  it('are long, unique and not recoverable from the hash', () => {
    const [first, second] = [tokens.random(), tokens.random()];
    expect(first).toHaveLength(43);
    expect(first).not.toBe(second);
    expect(tokens.hash(first)).not.toContain(first);
    expect(tokens.hash(first)).toBe(tokens.hash(first));
  });

  it('depend on the pepper', () => {
    const other = createTokenService({ ...testEnv, REFRESH_TOKEN_PEPPER: 'z'.repeat(40) });
    expect(other.hash('abc')).not.toBe(tokens.hash('abc'));
  });
});

describe('CSRF tokens', () => {
  it('are bound to one session', () => {
    const token = tokens.createCsrf('session-1');
    expect(tokens.verifyCsrf(token, 'session-1')).toBe(true);
    expect(tokens.verifyCsrf(token, 'session-2')).toBe(false);
  });

  it.each(['', 'a', 'a.b', 'a.b.c', undefined])('rejects %s', (token) => {
    expect(tokens.verifyCsrf(token, 'session-1')).toBe(false);
  });
});

describe('sealed mail', () => {
  const message = { to: 'a@b.test', template: 'verifyEmail', token: 'secret-token' };

  it('hides its content and opens again', () => {
    const sealed = tokens.seal(message);
    expect(Buffer.from(sealed, 'base64').toString()).not.toContain('secret-token');
    expect(tokens.open(sealed)).toEqual(message);
  });

  it('rejects altered data', () => {
    const bytes = Buffer.from(tokens.seal(message), 'base64');
    bytes[bytes.length - 1] ^= 1;
    expect(() => tokens.open(bytes.toString('base64'))).toThrow();
  });
});
