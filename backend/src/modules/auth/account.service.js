// What a signed-in user can do with their own password and sessions.
import { AppError, NotFoundError, UnauthorizedError } from '../../lib/errors.js';
import { hashPassword, verifyPassword } from '../../lib/password.js';
import { renderEmail } from './auth.emails.js';
import { authRepository as repo } from './auth.repository.js';

const wrongPassword = () =>
  new AppError(400, 'INVALID_PASSWORD', 'Your current password is incorrect', [
    { field: 'body.currentPassword', message: 'This password is incorrect' },
  ]);

const slice = ({ page, pageSize }) => ({ skip: (page - 1) * pageSize, take: pageSize });

const publicSession = (session, currentId) => ({
  id: session.id,
  current: session.id === currentId,
  userAgent: session.userAgent,
  ipAddress: session.ipAddress,
  createdAt: session.createdAt,
  lastUsedAt: session.lastUsedAt,
  expiresAt: session.expiresAt,
});

const publicLoginEvent = ({ id, outcome, ipAddress, userAgent, createdAt }) => ({
  id,
  outcome,
  ipAddress,
  userAgent,
  createdAt,
});

export function createAccountService({ db, mailer, env, clock = () => new Date() }) {
  const notify = async (to, template) => {
    try {
      await mailer.send(renderEmail(env, { to, template }));
    } catch {
      // Best-effort notification; a delivery failure does not fail the change.
    }
  };

  return {
    /** Keeps this session and ends every other one. */
    async changePassword({ userId, sessionId }, { currentPassword, newPassword }, meta) {
      const found = await db.transaction((tx) => repo.findUserById(tx, userId));
      if (!(await verifyPassword(found.passwordHash, currentPassword))) throw wrongPassword();
      const passwordHash = await hashPassword(newPassword);
      const now = clock();
      let email = null;

      await db.transaction(async (tx) => {
        const user = await repo.lockUser(tx, userId);
        // A reset or another change may have won while the hash was computed.
        if (!(await repo.findActiveSession(tx, userId, sessionId, now))) {
          throw new UnauthorizedError();
        }
        if (user.passwordHash !== found.passwordHash) throw wrongPassword();
        await repo.updateUser(tx, userId, { passwordHash, passwordChangedAt: now });
        await repo.invalidateResetTokens(tx, userId, now);
        await repo.revokeOtherSessions(tx, userId, sessionId, 'PASSWORD_CHANGE', now);
        await repo.audit(tx, { userId, action: 'auth.password_changed', meta });
        email = user.email;
      });
      if (email) await notify(email, 'passwordChanged');
    },

    async listSessions({ userId, sessionId }, query) {
      const now = clock();
      const { items, total } = await db.transaction((tx) =>
        repo.listSessions(tx, userId, now, slice(query)),
      );
      return {
        items: items.map((session) => publicSession(session, sessionId)),
        meta: { ...query, total },
      };
    },

    /** Another user's session is indistinguishable from one that does not exist. */
    async revokeSession(userId, targetId, meta) {
      const now = clock();
      await db.transaction(async (tx) => {
        if (!(await repo.findActiveSession(tx, userId, targetId, now))) {
          throw new NotFoundError('Session not found');
        }
        await repo.revokeSession(tx, targetId, 'REVOKED_BY_USER', now);
        await repo.audit(tx, { userId, action: 'auth.session_revoked', meta });
      });
    },

    async loginHistory(userId, query) {
      const { items, total } = await db.transaction((tx) =>
        repo.listLoginEvents(tx, userId, slice(query)),
      );
      return { items: items.map(publicLoginEvent), meta: { ...query, total } };
    },
  };
}
