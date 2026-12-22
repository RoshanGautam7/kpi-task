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
};

/** Wrong passwords in a row before the account locks. */
export const MAX_FAILED_LOGINS = 5;

const invalidCredentials = () =>
  new UnauthorizedError('The sign-in details are incorrect', 'INVALID_CREDENTIALS');
const accountLocked = () =>
  new AppError(
    423,
    'ACCOUNT_LOCKED',
    'This account is locked after too many wrong passwords. Ask a teammate to unlock it.',
  );
const invalidSession = () =>
  new UnauthorizedError('Your session has ended. Sign in again.', 'SESSION_INVALID');
/** Only these account fields ever leave the server. */
export const publicUser = (user) => ({
  id: user.id,
  email: user.email,
  username: user.username,
  fullName: user.fullName,
  avatarUrl: user.avatarUrl,
  status: user.status,
});

export function createAuthService({ db, tokens, clock = () => new Date() }) {
  const later = (now, ms) => new Date(now.getTime() + ms);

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
    /** `identifier` is an email address or a username; usernames cannot contain "@". */
    async login({ identifier, password }, meta) {
      const found = await db.transaction((tx) =>
        identifier.includes('@')
          ? repo.findUserByEmail(tx, identifier)
          : repo.findUserByUsername(tx, identifier),
      );
      // Password work happens outside transactions and runs even for unknown accounts.
      const matches = found
        ? await verifyPassword(found.passwordHash, password)
        : await verifyAgainstDummy(password);
      const upgraded =
        matches && needsRehash(found.passwordHash) ? await hashPassword(password) : null;
      const now = clock();
      const event = {
        emailHash: tokens.hashEmail(identifier),
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      };

      // Failures are returned, not thrown, so that the count and the lock commit.
      const result = await db.transaction(async (tx) => {
        // Re-read under lock: parallel guesses are counted one at a time.
        const user = found && (await repo.lockUser(tx, found.id));
        const record = (outcome) => repo.recordLogin(tx, { ...event, userId: user?.id, outcome });
        const correct = matches && user?.passwordHash === found.passwordHash;

        if (user?.status !== 'ACTIVE') {
          await record(correct ? user.status : 'BAD_CREDENTIALS');
          return { error: invalidCredentials };
        }
        if (user.lockedAt) {
          await record('LOCKED');
          return { error: accountLocked };
        }
        if (!correct) {
          const failedLoginCount = user.failedLoginCount + 1;
          const locks = failedLoginCount >= MAX_FAILED_LOGINS;
          await repo.updateUser(tx, user.id, { failedLoginCount, ...(locks && { lockedAt: now }) });
          await record('BAD_CREDENTIALS');
          if (!locks) return { error: invalidCredentials };
          await repo.audit(tx, { userId: user.id, action: 'auth.account_locked', meta });
          return { error: accountLocked };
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
          failedLoginCount: 0,
          ...(upgraded && { passwordHash: upgraded }),
        });
        await record('SUCCESS');
        await repo.audit(tx, { userId: user.id, action: 'auth.login', meta });
        return { user: updated, sessionId: session.id, issued };
      });

      if (result.error) throw result.error();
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

    /** Checked on every request, so revocation and deactivation apply immediately. */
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
      return { userId: session.userId, sessionId: session.id };
    },

    async currentUser(userId) {
      return publicUser(await db.transaction((tx) => repo.findUserById(tx, userId)));
    },
  };
}
