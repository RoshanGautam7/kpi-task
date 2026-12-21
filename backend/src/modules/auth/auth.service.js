import { AppError, ForbiddenError, NotFoundError, UnauthorizedError } from '../../lib/errors.js';
import {
  hashPassword,
  needsRehash,
  verifyAgainstDummy,
  verifyPassword,
} from '../../lib/password.js';
import { ACCESS_TOKEN_SECONDS } from '../../lib/tokens.js';
import { renderEmail } from './auth.emails.js';
import { authRepository as repo } from './auth.repository.js';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
export const LIFETIMES = {
  sessionAbsolute: 30 * DAY,
  refreshIdle: 14 * DAY,
  refreshRaceGrace: 10_000,
  verification: DAY,
  passwordReset: 30 * MINUTE,
  invitation: 7 * DAY,
};

const slice = ({ page, pageSize }) => ({ skip: (page - 1) * pageSize, take: pageSize });

const publicInvitation = (invite) => ({
  id: invite.id,
  email: invite.email,
  invitedBy: invite.invitedBy?.fullName ?? null,
  createdAt: invite.createdAt,
  expiresAt: invite.expiresAt,
});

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
  avatarUrl: user.avatarUrl,
  status: user.status,
  emailVerified: Boolean(user.emailVerifiedAt),
});

export function createAuthService({ db, tokens, mailer, env, clock = () => new Date() }) {
  const later = (now, ms) => new Date(now.getTime() + ms);

  // Email delivery is best-effort and happens after the transaction commits, so a
  // mail failure never rolls back or fails the account action that triggered it.
  const notify = async (to, template, token) => {
    try {
      await mailer.send(renderEmail(env, { to, template, token }));
    } catch {
      // Delivery is not guaranteed; the user can request another message.
    }
  };

  // Locked, so that simultaneous requests cannot leave two usable links.
  async function lockByEmail(tx, email) {
    const found = await repo.findUserByEmail(tx, email);
    return found && repo.lockUser(tx, found.id);
  }

  // Issues a fresh verification token inside `tx`; returns the raw token to email.
  async function issueVerification(tx, user, now) {
    await repo.invalidateVerificationTokens(tx, user.id, now);
    const token = tokens.random();
    await repo.createVerificationToken(tx, {
      userId: user.id,
      email: user.email,
      tokenHash: tokens.hash(token),
      expiresAt: later(now, LIFETIMES.verification),
    });
    return token;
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
    /**
     * Bootstrap registration: only the first account can be created this way. Every
     * later member joins by invitation. Behaves the same for any address once the
     * team exists, so it never reveals who has an account.
     */
    async register({ email, password, fullName }, meta) {
      const passwordHash = await hashPassword(password);
      const now = clock();
      let verifyToken = null;

      await db.transaction(async (tx) => {
        await repo.lockRegistration(tx);
        if ((await repo.countUsers(tx)) > 0) {
          throw new ForbiddenError(
            'New accounts are created by invitation only',
            'REGISTRATION_CLOSED',
          );
        }
        const user = await repo.createUser(tx, { email, passwordHash, fullName });
        verifyToken = await issueVerification(tx, user, now);
        await repo.audit(tx, { userId: user.id, action: 'auth.registered', meta });
      });

      await notify(email, 'verifyEmail', verifyToken);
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
      let send = null;
      await db.transaction(async (tx) => {
        const user = await lockByEmail(tx, email);
        if (user?.status === 'ACTIVE' && !user.emailVerifiedAt) {
          send = { to: user.email, token: await issueVerification(tx, user, now) };
        }
      });
      if (send) await notify(send.to, 'verifyEmail', send.token);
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
      let reuseEmail = null;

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
          reuseEmail = session.user.email;
          return { error: invalidSession };
        }

        if (token.expiresAt <= now) return { error: invalidSession };
        const issued = await issueRefresh(tx, session, now);
        await repo.markRefreshUsed(tx, token.id, issued.id, now);
        await repo.touchSession(tx, session.id, now);
        return { user: session.user, sessionId: session.id, issued };
      });

      if (reuseEmail) await notify(reuseEmail, 'sessionReuse');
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
      let send = null;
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
        send = { to: user.email, token };
      });
      if (send) await notify(send.to, 'resetPassword', send.token);
    },

    async resetPassword({ token, password }, meta) {
      const tokenHash = tokens.hash(token);
      // Check before hashing, so invalid links cost little.
      const exists = await db.transaction((tx) => repo.findResetToken(tx, tokenHash, clock()));
      if (!exists) throw invalidToken();
      const passwordHash = await hashPassword(password);
      const now = clock();
      let email = null;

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
        email = user.email;
      });
      if (email) await notify(email, 'passwordChanged');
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
      return {
        userId: session.userId,
        sessionId: session.id,
        emailVerified: Boolean(session.user.emailVerifiedAt),
      };
    },

    /** Any active member may invite a new teammate by email. */
    async createInvitation({ email }, inviterUserId, meta) {
      const now = clock();
      let send = null;
      let invitation;
      try {
        invitation = await db.transaction(async (tx) => {
          if (await repo.findUserByEmail(tx, email)) {
            throw new AppError(409, 'ALREADY_MEMBER', 'That address already has an account');
          }
          await repo.invalidatePendingInvitations(tx, email, now);
          const token = tokens.random();
          const row = await repo.createInvitation(tx, {
            email,
            tokenHash: tokens.hash(token),
            invitedByUserId: inviterUserId,
            expiresAt: later(now, LIFETIMES.invitation),
          });
          await repo.audit(tx, {
            userId: inviterUserId,
            action: 'auth.invited',
            targetType: 'invitation',
            targetId: row.id,
            meta,
          });
          send = { to: email, token };
          return row;
        });
      } catch (error) {
        // A simultaneous invitation to the same address won the unique index.
        if (error.code === 'P2002') {
          throw new AppError(409, 'INVITE_PENDING', 'That address already has an invitation');
        }
        throw error;
      }
      if (send) await notify(send.to, 'invite', send.token);
      return publicInvitation(invitation);
    },

    async listInvitations(query) {
      const now = clock();
      const { items, total } = await db.transaction((tx) =>
        repo.listInvitations(tx, now, slice(query)),
      );
      return { items: items.map(publicInvitation), meta: { ...query, total } };
    },

    async revokeInvitation(userId, id, meta) {
      const now = clock();
      await db.transaction(async (tx) => {
        if (!(await repo.findPendingInvitation(tx, id, now))) {
          throw new NotFoundError('Invitation not found');
        }
        await repo.revokeInvitation(tx, id, now);
        await repo.audit(tx, {
          userId,
          action: 'auth.invite_revoked',
          targetType: 'invitation',
          targetId: id,
          meta,
        });
      });
    },

    /** Resolves a token to the invited address, so the accept form can prefill it. */
    async lookupInvitation({ token }) {
      const invite = await db.transaction((tx) =>
        repo.findLiveInvitation(tx, tokens.hash(token), clock()),
      );
      if (!invite) throw invalidToken();
      return { email: invite.email };
    },

    /** Creates the invited member's account and signs them in. */
    async acceptInvitation({ token, password, fullName }, meta) {
      const tokenHash = tokens.hash(token);
      const exists = await db.transaction((tx) => repo.findLiveInvitation(tx, tokenHash, clock()));
      if (!exists) throw invalidToken();
      const passwordHash = await hashPassword(password);
      const now = clock();

      const result = await db.transaction(async (tx) => {
        const invite = await repo.findLiveInvitation(tx, tokenHash, now);
        // Claiming first serialises concurrent accepts of the same invitation.
        if (!invite || !(await repo.claimInvitation(tx, invite.id, now))) throw invalidToken();
        if (await repo.findUserByEmail(tx, invite.email)) throw invalidToken();

        // Accepting the invitation proves control of the address, so it is verified.
        const user = await repo.createUser(tx, {
          email: invite.email,
          passwordHash,
          fullName,
          emailVerifiedAt: now,
        });
        await repo.setInvitationAccepter(tx, invite.id, user.id);
        const session = await repo.createSession(tx, {
          userId: user.id,
          userAgent: meta.userAgent,
          ipAddress: meta.ipAddress,
          expiresAt: later(now, LIFETIMES.sessionAbsolute),
        });
        const issued = await issueRefresh(tx, session, now);
        await repo.updateUser(tx, user.id, { lastLoginAt: now });
        await repo.recordLogin(tx, {
          emailHash: tokens.hashEmail(invite.email),
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          userId: user.id,
          outcome: 'SUCCESS',
        });
        await repo.audit(tx, { userId: user.id, action: 'auth.invite_accepted', meta });
        return { user, sessionId: session.id, issued };
      });

      return grant(result.user, result.sessionId, result.issued);
    },

    async currentUser(userId) {
      return publicUser(await db.transaction((tx) => repo.findUserById(tx, userId)));
    },

    /** Whether the team still needs its first (bootstrap) account. */
    async setupState() {
      const count = await db.transaction((tx) => repo.countUsers(tx));
      return { setupRequired: count === 0 };
    },
  };
}
