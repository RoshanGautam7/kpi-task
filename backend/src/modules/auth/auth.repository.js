// Every query here is narrow: by token hash, by email, or by an ID the server has
// already established. There is no Row-Level Security (a single shared team), so
// authorization is the service layer's responsibility.

const unusedAndLive = (now) => ({ usedAt: null, expiresAt: { gt: now } });

// Neither revoked nor past its absolute or idle expiry.
const activeSessions = (userId, now) => ({
  userId,
  revokedAt: null,
  expiresAt: { gt: now },
  refreshTokens: { some: unusedAndLive(now) },
});

export const authRepository = {
  countUsers: (tx) => tx.user.count(),
  // Serialises account creation so two concurrent bootstraps cannot both win.
  // $executeRaw avoids deserialising the function's void return column.
  lockRegistration: (tx) => tx.$executeRaw`SELECT pg_advisory_xact_lock(727)`,

  findUserByEmail: (tx, email) => tx.user.findUnique({ where: { email } }),
  findUserById: (tx, id) => tx.user.findUnique({ where: { id } }),
  countActiveMembers: (tx) => tx.user.count({ where: { status: 'ACTIVE' } }),
  // Serialises membership changes so concurrent removals cannot empty the team.
  lockMembership: (tx) => tx.$executeRaw`SELECT pg_advisory_xact_lock(728)`,
  /** The whole team roster: active members first, then by longevity. */
  listMembers: (tx) =>
    tx.user.findMany({
      orderBy: [{ status: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
    }),
  createUser: (tx, data) => tx.user.create({ data }),
  updateUser: (tx, id, data) => tx.user.update({ where: { id }, data }),
  /** Serialises sign-in against password reset and change. */
  async lockUser(tx, id) {
    await tx.$queryRaw`SELECT 1 FROM users WHERE id = ${id}::uuid FOR UPDATE`;
    return tx.user.findUnique({ where: { id } });
  },

  createSession: (tx, data) => tx.userSession.create({ data }),
  findSessionWithUser: (tx, id) =>
    tx.userSession.findUnique({ where: { id }, include: { user: true } }),
  touchSession: (tx, id, lastUsedAt) =>
    tx.userSession.update({ where: { id }, data: { lastUsedAt } }),
  revokeSession: (tx, id, revokeReason, revokedAt) =>
    tx.userSession.updateMany({
      where: { id, revokedAt: null },
      data: { revokedAt, revokeReason },
    }),
  revokeUserSessions: (tx, userId, revokeReason, revokedAt) =>
    tx.userSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt, revokeReason },
    }),

  async listSessions(tx, userId, now, page) {
    const where = activeSessions(userId, now);
    const items = await tx.userSession.findMany({
      where,
      orderBy: [{ lastUsedAt: 'desc' }, { id: 'asc' }],
      ...page,
    });
    return { items, total: await tx.userSession.count({ where }) };
  },
  findActiveSession: (tx, userId, id, now) =>
    tx.userSession.findFirst({ where: { ...activeSessions(userId, now), id } }),
  revokeOtherSessions: (tx, userId, keepId, revokeReason, revokedAt) =>
    tx.userSession.updateMany({
      where: { userId, revokedAt: null, id: { not: keepId } },
      data: { revokedAt, revokeReason },
    }),
  async listLoginEvents(tx, userId, page) {
    const where = { userId };
    const items = await tx.loginEvent.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      ...page,
    });
    return { items, total: await tx.loginEvent.count({ where }) };
  },

  createRefreshToken: (tx, data) => tx.refreshToken.create({ data }),
  findRefreshToken: (tx, tokenHash) => tx.refreshToken.findUnique({ where: { tokenHash } }),
  /** Locks the token, then its session, so parallel refreshes are handled one at a time. */
  async lockRefreshToken(tx, tokenHash) {
    await tx.$queryRaw`SELECT 1 FROM refresh_tokens WHERE token_hash = ${tokenHash} FOR UPDATE`;
    const token = await tx.refreshToken.findUnique({
      where: { tokenHash },
      include: { replacedBy: true },
    });
    if (!token) return null;
    await tx.$queryRaw`SELECT 1 FROM user_sessions WHERE id = ${token.sessionId}::uuid FOR UPDATE`;
    const session = await authRepository.findSessionWithUser(tx, token.sessionId);
    return { ...token, session };
  },
  markRefreshUsed: (tx, id, replacedById, usedAt) =>
    tx.refreshToken.update({ where: { id }, data: { usedAt, replacedById } }),

  createResetToken: (tx, data) => tx.passwordResetToken.create({ data }),
  findResetToken: (tx, tokenHash, now) =>
    tx.passwordResetToken.findFirst({ where: { tokenHash, ...unusedAndLive(now) } }),
  /** Single use: only the caller that changes the row may act on the token. */
  async claimResetToken(tx, id, now) {
    const result = await tx.passwordResetToken.updateMany({
      where: { id, ...unusedAndLive(now) },
      data: { usedAt: now },
    });
    return result.count === 1;
  },
  invalidateResetTokens: (tx, userId, usedAt) =>
    tx.passwordResetToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt } }),

  createVerificationToken: (tx, data) => tx.emailVerificationToken.create({ data }),
  findVerificationToken: (tx, tokenHash, now) =>
    tx.emailVerificationToken.findFirst({ where: { tokenHash, ...unusedAndLive(now) } }),
  async claimVerificationToken(tx, id, now) {
    const result = await tx.emailVerificationToken.updateMany({
      where: { id, ...unusedAndLive(now) },
      data: { usedAt: now },
    });
    return result.count === 1;
  },
  invalidateVerificationTokens: (tx, userId, usedAt) =>
    tx.emailVerificationToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt } }),

  createInvitation: (tx, data) => tx.invitation.create({ data }),
  findLiveInvitation: (tx, tokenHash, now) =>
    tx.invitation.findFirst({
      where: { tokenHash, acceptedAt: null, revokedAt: null, expiresAt: { gt: now } },
    }),
  findPendingInvitation: (tx, id, now) =>
    tx.invitation.findFirst({
      where: { id, acceptedAt: null, revokedAt: null, expiresAt: { gt: now } },
    }),
  async listInvitations(tx, now, page) {
    const where = { acceptedAt: null, revokedAt: null, expiresAt: { gt: now } };
    const items = await tx.invitation.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      include: { invitedBy: { select: { fullName: true } } },
      ...page,
    });
    return { items, total: await tx.invitation.count({ where }) };
  },
  /** Single use: only the caller that marks it accepted may continue. */
  async claimInvitation(tx, id, now) {
    const result = await tx.invitation.updateMany({
      where: { id, acceptedAt: null, revokedAt: null, expiresAt: { gt: now } },
      data: { acceptedAt: now },
    });
    return result.count === 1;
  },
  setInvitationAccepter: (tx, id, acceptedUserId) =>
    tx.invitation.update({ where: { id }, data: { acceptedUserId } }),
  revokeInvitation: (tx, id, now) =>
    tx.invitation.updateMany({
      where: { id, acceptedAt: null, revokedAt: null },
      data: { revokedAt: now },
    }),
  invalidatePendingInvitations: (tx, email, now) =>
    tx.invitation.updateMany({
      where: { email, acceptedAt: null, revokedAt: null },
      data: { revokedAt: now },
    }),

  revokeInvitationsSentBy: (tx, invitedByUserId, now) =>
    tx.invitation.updateMany({
      where: { invitedByUserId, acceptedAt: null, revokedAt: null },
      data: { revokedAt: now },
    }),

  recordLogin: (tx, data) => tx.loginEvent.create({ data }),
  /** Append-only: the application role may insert here but never update or delete. */
  audit: (tx, { userId, action, meta, targetType = 'user', targetId }) =>
    tx.auditLog.create({
      data: {
        actorUserId: userId ?? null,
        action,
        targetType,
        targetId: targetId ?? userId ?? null,
        requestId: meta.requestId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
    }),
};
