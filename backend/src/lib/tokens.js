import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import { jwtVerify, SignJWT } from 'jose';

export const ACCESS_TOKEN_SECONDS = 10 * 60;
const ISSUER = 'workflow-crm';
const AUDIENCE = 'workflow-crm-api';

export function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && timingSafeEqual(left, right);
}

/** All secret-dependent operations, bound once to the configured keys. */
export function createTokenService(env) {
  const accessKey = new TextEncoder().encode(env.JWT_ACCESS_SECRET);
  const mailKey = createHash('sha256').update(env.MAIL_ENCRYPTION_KEY).digest();
  const hmac = (key, value) => createHmac('sha256', key).update(value).digest('base64url');

  return {
    /** A random token for the user; only `hash(token)` is ever stored. */
    random: () => randomBytes(32).toString('base64url'),
    hash: (token) => hmac(env.REFRESH_TOKEN_PEPPER, `token:${token}`),
    hashEmail: (email) => hmac(env.REFRESH_TOKEN_PEPPER, `email:${email}`),

    signAccess({ userId, sessionId }) {
      return new SignJWT({ sid: sessionId })
        .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
        .setSubject(userId)
        .setIssuer(ISSUER)
        .setAudience(AUDIENCE)
        .setIssuedAt()
        .setExpirationTime(`${ACCESS_TOKEN_SECONDS}s`)
        .sign(accessKey);
    },
    /** Resolves to `{ userId, sessionId }`, or null for any invalid token. */
    async verifyAccess(token) {
      try {
        const { payload } = await jwtVerify(token, accessKey, {
          algorithms: ['HS256'],
          issuer: ISSUER,
          audience: AUDIENCE,
          requiredClaims: ['sub', 'sid', 'exp'],
        });
        return { userId: payload.sub, sessionId: payload.sid };
      } catch {
        return null;
      }
    },

    /** Signed double-submit token, valid only for one session. */
    createCsrf(sessionId) {
      const nonce = randomBytes(16).toString('base64url');
      return `${nonce}.${hmac(env.CSRF_SECRET, `${sessionId}.${nonce}`)}`;
    },
    verifyCsrf(token, sessionId) {
      const [nonce, signature, extra] = String(token).split('.');
      if (!nonce || !signature || extra !== undefined) return false;
      return safeEqual(signature, hmac(env.CSRF_SECRET, `${sessionId}.${nonce}`));
    },

    /** Queued mail contains raw tokens, so it is encrypted while it waits. */
    seal(value) {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', mailKey, iv);
      const data = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()]);
      return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
    },
    open(sealed) {
      const bytes = Buffer.from(sealed, 'base64');
      const decipher = createDecipheriv('aes-256-gcm', mailKey, bytes.subarray(0, 12), {
        authTagLength: 16,
      });
      decipher.setAuthTag(bytes.subarray(12, 28));
      const data = Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]);
      return JSON.parse(data.toString());
    },
  };
}
