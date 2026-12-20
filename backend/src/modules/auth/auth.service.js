import { AppError, ForbiddenError, UnauthorizedError } from '../../lib/errors.js';
import {
  hashPassword,
  needsRehash,
  verifyAgainstDummy,
  verifyPassword,
} from '../../lib/password.js';
import { ACCESS_TOKEN_SECONDS } from '../../lib/tokens.js';
import { authRepository as repo } from './auth.repository.js';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
export const LIFETIMES = {
  sessionAbsolute: 30 * DAY,
  refreshIdle: 14 * DAY,
  refreshRaceGrace: 10_000,
  verification: DAY,
  passwordReset: 30 * MINUTE,
};

const invalidCredentials = () =>
  new UnauthorizedError('Email or password is incorrect', 'INVALID_CREDENTIALS');
const invalidSession = () =>
  new UnauthorizedError('Your session has ended. Sign in again.', 'SESSION_INVALID');
const invalidToken = () =>
  new AppError(400, 'INVALID_TOKEN', 'This link is invalid or has expired');

/** Only these account fields ever leave the server. */
export const publicUser = (user) => ({
  id: user.id,
  email: user.email,
  fullName: user.fullName,
  emailVerified: Boolean(user.emailVerifiedAt),
  timezone: user.timezone,
  theme: user.theme,
});

export function createAuthService({ db, tokens, clock = () => new Date() }) {
  const later = (now, ms) => new Date(now.getTime() + ms);
  const send = (tx, to, template, token) =>
    repo.queueEmail(tx, tokens.seal({ to, template, token }));

  // Locked, so that simultaneous requests cannot leave two usable links.
  async function lockByEmail(tx, email) {
    const found = await repo.findUserByEmail(tx, email);
    return found && repo.lockUser(tx, found.id);
  }

  async function issueVerification(tx, user, now) {
    await repo.invalidateVerificationTokens(tx, user.id, now);
    const token = tokens.random();
    await repo.createVerificationToken(tx, {
      userId: user.id,
      email: user.email,
      tokenHash: tokens.hash(token),
      expiresAt: later(now, LIFETIMES.verification),
    });
    await send(tx, user.email, 'verifyEmail', token);
  }

  async function issueRefresh(tx, session, now) {
    const refreshToken = tokens.random();
    const idleEnd = later(now, LIFETIMES.refreshIdle);
    const expiresAt = idleEnd < session.expiresAt ? idleEnd : session.expiresAt;
    const row = await repo.createRefreshToken(tx, {
      sessionId: session.id,
      tokenHash: tokens.hash(refreshToken),
      expiresAt,
    });
    return { id: row.id, refreshToken, expiresAt };
  }

  async function grant(user, sessionId, issued) {
    return {
      user: publicUser(user),
      accessToken: await tokens.signAccess({ userId: user.id, sessionId }),
      expiresIn: ACCESS_TOKEN_SECONDS,
      csrfToken: tokens.createCsrf(sessionId),
      refreshToken: issued.refreshToken,
      expiresAt: issued.expiresAt,
    };
  }

  const checkCsrf = (csrfToken, sessionId) => {
    if (!tokens.verifyCsrf(csrfToken, sessionId)) {
      throw new ForbiddenError('The security token is missing or invalid', 'CSRF_INVALID');
    }
  };

  return {
    /** Behaves identically whether or not the address already has an account. */
    async register({ email, password, fullName }, meta) {
      const passwordHash = await hashPassword(password);
      const now = clock();
      const attempt = () =>
        db.transaction(async (tx) => {
          const existing = await repo.findUserByEmail(tx, email);
          if (existing) return send(tx, email, 'accountExists');
          const user = await repo.createUser(tx, { email, passwordHash, fullName });
          await issueVerification(tx, user, now);
          await repo.audit(tx, { userId: user.id, action: 'auth.registered', meta });
        });
      try {
        await attempt();
      } catch (error) {
        // A simultaneous registration won; treat the address as existing.
        if (error.code !== 'P2002') throw error;
        await attempt();
      }
    },

    async verifyEmail({ token }, meta) {
      const now = clock();
      await db.transaction(async (tx) => {
        const found = await repo.findVerificationToken(tx, tokens.hash(token), now);
        if (!found || !(await repo.claimVerificationToken(tx, found.id, now))) {
          throw invalidToken();
        }
        const user = await repo.findUserById(tx, found.userId);
        if (user.status !== 'ACTIVE' || user.email !== found.email) throw invalidToken();
        await repo.updateUser(tx, user.id, { emailVerifiedAt: user.emailVerifiedAt ?? now });
        await repo.audit(tx, { userId: user.id, action: 'auth.email_verified', meta });
      });
    },

    async resendVerification({ email }) {
      const now = clock();
      await db.transaction(async (tx) => {
        const user = await lockByEmail(tx, email);
        if (user?.status === 'ACTIVE' && !user.emailVerifiedAt) {
          await issueVerification(tx, user, now);
        }
      });
    },

    async login({ email, password }, meta) {
      const found = await db.transaction((tx) => repo.findUserByEmail(tx, email));
      // Password work happens outside transactions and runs even for unknown accounts.
      const matches = found
        ? await verifyPassword(found.passwordHash, password)
        : await verifyAgainstDummy(password);
      const upgraded =
        matches && needsRehash(found.passwordHash) ? await hashPassword(password) : null;
      const now = clock();
      const event = {
        emailHash: tokens.hashEmail(email),
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      };

      const result = await db.transaction(async (tx) => {
        // Re-read under lock: the password or status may have changed meanwhile.
        const user = found && (await repo.lockUser(tx, found.id));
        const correct = matches && user?.passwordHash === found.passwordHash;
        if (!correct || user.status !== 'ACTIVE') {
          const outcome = correct ? user.status : 'BAD_CREDENTIALS';
          await repo.recordLogin(tx, { ...event, userId: user?.id, outcome });
          return null;
        }
        const session = await repo.createSession(tx, {
          userId: user.id,
          userAgent: meta.userAgent,
          ipAddress: meta.ipAddress,
          expiresAt: later(now, LIFETIMES.sessionAbsolute),
        });
        const issued = await issueRefresh(tx, session, now);
        const updated = await repo.updateUser(tx, user.id, {
          lastLoginAt: now,
          ...(upgraded && { passwordHash: upgraded }),
        });
        await repo.recordLogin(tx, { ...event, userId: user.id, outcome: 'SUCCESS' });
        await repo.audit(tx, { userId: user.id, action: 'auth.login', meta });
        return { user: updated, sessionId: session.id, issued };
      });

      if (!result) throw invalidCredentials();
      return grant(result.user, result.sessionId, result.issued);
    },

    /** Rotates the refresh token. Reusing a spent one ends the whole session. */
    async refresh({ refreshToken, csrfToken }, meta) {
      if (!refreshToken) throw invalidSession();
      const now = clock();
      const result = await db.transaction(async (tx) => {
        const token = await repo.lockRefreshToken(tx, tokens.hash(refreshToken));
        if (!token) return { error: invalidSession };
        const { session } = token;
        checkCsrf(csrfToken, session.id);
        if (session.revokedAt || session.expiresAt <= now) return { error: invalidSession };
        if (session.user.status !== 'ACTIVE') {
          await repo.revokeSession(tx, session.id, 'ACCOUNT_INACTIVE', now);
          return { error: invalidSession };
        }

        if (token.usedAt) {
          // Two tabs refreshing at once: the browser already holds the new cookie.
          const race =
            now - token.usedAt <= LIFETIMES.refreshRaceGrace &&
            token.replacedBy &&
            !token.replacedBy.usedAt &&
            session.userAgent === meta.userAgent;
          if (race) {
            return {
              error: () => new AppError(409, 'REFRESH_RACE', 'Already refreshed. Retry.'),
            };
          }
          // Returned, not thrown, so that the revocation is committed.
          await repo.revokeSession(tx, session.id, 'TOKEN_REUSE', now);
          await repo.audit(tx, { userId: session.userId, action: 'auth.token_reuse', meta });
          await send(tx, session.user.email, 'sessionReuse');
          return { error: invalidSession };
        }

        if (token.expiresAt <= now) return { error: invalidSession };
        const issued = await issueRefresh(tx, session, now);
        await repo.markRefreshUsed(tx, token.id, issued.id, now);
        await repo.touchSession(tx, session.id, now);
        return { user: session.user, sessionId: session.id, issued };
      });

      if (result.error) throw result.error();
      return grant(result.user, result.sessionId, result.issued);
    },

    async logout({ refreshToken, csrfToken }, meta) {
      if (!refreshToken) return;
      const now = clock();
      await db.transaction(async (tx) => {
        const token = await repo.findRefreshToken(tx, tokens.hash(refreshToken));
        if (!token) return;
        checkCsrf(csrfToken, token.sessionId);
        const session = await repo.findSessionWithUser(tx, token.sessionId);
        await repo.revokeSession(tx, session.id, 'LOGOUT', now);
        await repo.audit(tx, { userId: session.userId, action: 'auth.logout', meta });
      });
    },

    async logoutAll(userId, meta) {
      const now = clock();
      await db.transaction(async (tx) => {
        await repo.revokeUserSessions(tx, userId, 'LOGOUT_ALL', now);
        await repo.audit(tx, { userId, action: 'auth.logout_all', meta });
      });
    },

    /** A replacement CSRF token for the session behind a still-usable refresh cookie. */
    async issueCsrf(refreshToken) {
      if (!refreshToken) throw invalidSession();
      const now = clock();
      const session = await db.transaction(async (tx) => {
        const token = await repo.findRefreshToken(tx, tokens.hash(refreshToken));
        if (!token || token.usedAt || token.expiresAt <= now) return null;
        return repo.findSessionWithUser(tx, token.sessionId);
      });
      const usable =
        session &&
        !session.revokedAt &&
        session.expiresAt > now &&
        session.user.status === 'ACTIVE';
      if (!usable) throw invalidSession();
      return { csrfToken: tokens.createCsrf(session.id), expiresAt: session.expiresAt };
    },

    async forgotPassword({ email }) {
      const now = clock();
      await db.transaction(async (tx) => {
        const user = await lockByEmail(tx, email);
        if (user?.status !== 'ACTIVE') return;
        await repo.invalidateResetTokens(tx, user.id, now);
        const token = tokens.random();
        await repo.createResetToken(tx, {
          userId: user.id,
          tokenHash: tokens.hash(token),
          expiresAt: later(now, LIFETIMES.passwordReset),
        });
        await send(tx, user.email, 'resetPassword', token);
      });
    },

    async resetPassword({ token, password }, meta) {
      const tokenHash = tokens.hash(token);
      // Check before hashing, so invalid links cost little.
      const exists = await db.transaction((tx) => repo.findResetToken(tx, tokenHash, clock()));
      if (!exists) throw invalidToken();
      const passwordHash = await hashPassword(password);
      const now = clock();

      await db.transaction(async (tx) => {
        const user = await repo.lockUser(tx, exists.userId);
        if (user.status !== 'ACTIVE' || !(await repo.claimResetToken(tx, exists.id, now))) {
          throw invalidToken();
        }
        // Receiving the link also proves control of the address.
        await repo.updateUser(tx, user.id, {
          passwordHash,
          passwordChangedAt: now,
          emailVerifiedAt: user.emailVerifiedAt ?? now,
        });
        await repo.invalidateResetTokens(tx, user.id, now);
        await repo.revokeUserSessions(tx, user.id, 'PASSWORD_RESET', now);
        await repo.audit(tx, { userId: user.id, action: 'auth.password_reset', meta });
        await send(tx, user.email, 'passwordChanged');
      });
    },

    /** Checked on every request, so revocation and suspension apply immediately. */
    async identifyAccess(accessToken) {
      const claims = await tokens.verifyAccess(accessToken);
      if (!claims) return null;
      const session = await db.transaction((tx) => repo.findSessionWithUser(tx, claims.sessionId));
      const usable =
        session &&
        session.userId === claims.userId &&
        !session.revokedAt &&
        session.expiresAt > clock() &&
        session.user.status === 'ACTIVE';
      if (!usable) return null;
      return {
        userId: session.userId,
        sessionId: session.id,
        emailVerified: Boolean(session.user.emailVerifiedAt),
        isPlatformAdmin: session.user.isPlatformAdmin,
      };
    },

    async currentUser(userId) {
      return publicUser(await db.transaction((tx) => repo.findUserById(tx, userId)));
    },
  };
}
