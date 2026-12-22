// The team roster. A single team with equal permissions, so any member may add,
// unlock, re-password or remove any other member. Acting on yourself is refused:
// your own password changes on the Account page, which asks for the current one.
import { AppError, ForbiddenError, NotFoundError } from '../../lib/errors.js';
import { hashPassword } from '../../lib/password.js';
import { authRepository as repo } from './auth.repository.js';

const publicMember = (user) => ({
  id: user.id,
  email: user.email,
  username: user.username,
  fullName: user.fullName,
  avatarUrl: user.avatarUrl,
  status: user.status,
  locked: Boolean(user.lockedAt),
  createdAt: user.createdAt,
});

const taken = (code, field, message) =>
  new AppError(409, code, message, [{ field: `body.${field}`, message }]);

const unlocked = { failedLoginCount: 0, lockedAt: null };

export function createTeamService({ db, clock = () => new Date() }) {
  const notSelf = (actorUserId, targetId, message) => {
    if (actorUserId === targetId) throw new ForbiddenError(message, 'NOT_ON_YOURSELF');
  };

  async function lockActiveMember(tx, id) {
    const target = await repo.lockUser(tx, id);
    if (target?.status !== 'ACTIVE') throw new NotFoundError('Member not found');
    return target;
  }

  return {
    async listMembers() {
      const members = await db.transaction((tx) => repo.listMembers(tx));
      return { items: members.map(publicMember) };
    },

    /**
     * Creates an account, or brings a removed one back under the same email.
     * `actorUserId` is null when the account is created from the command line.
     */
    async addMember(actorUserId, { fullName, username, email, password }, meta) {
      const passwordHash = await hashPassword(password);
      const now = clock();

      const member = await db.transaction(async (tx) => {
        await repo.lockMembership(tx);
        const existing = await repo.findUserByEmail(tx, email);
        if (existing?.status === 'ACTIVE') {
          throw taken('ALREADY_MEMBER', 'email', 'That email already belongs to a member');
        }
        const namesake = await repo.findUserByUsername(tx, username);
        if (namesake && namesake.id !== existing?.id) {
          throw taken('USERNAME_TAKEN', 'username', 'That username is taken');
        }

        const data = { fullName, username, passwordHash };
        const user = existing
          ? await repo.updateUser(tx, existing.id, {
              ...data,
              ...unlocked,
              status: 'ACTIVE',
              deactivatedAt: null,
              passwordChangedAt: now,
            })
          : await repo.createUser(tx, { ...data, email });
        await repo.audit(tx, {
          userId: actorUserId,
          action: existing ? 'team.member_restored' : 'team.member_added',
          targetId: user.id,
          meta,
        });
        return user;
      });

      return publicMember(member);
    },

    async unlockMember(actorUserId, targetId, meta) {
      notSelf(actorUserId, targetId, 'Ask a teammate to unlock your account');
      await db.transaction(async (tx) => {
        await lockActiveMember(tx, targetId);
        await repo.updateUser(tx, targetId, unlocked);
        await repo.audit(tx, {
          userId: actorUserId,
          action: 'team.member_unlocked',
          targetId,
          meta,
        });
      });
    },

    /** For a teammate who forgot theirs. It also unlocks them and signs them out. */
    async setMemberPassword(actorUserId, targetId, { password }, meta) {
      notSelf(actorUserId, targetId, 'Change your own password on the Account page');
      const passwordHash = await hashPassword(password);
      const now = clock();
      await db.transaction(async (tx) => {
        await lockActiveMember(tx, targetId);
        await repo.updateUser(tx, targetId, {
          ...unlocked,
          passwordHash,
          passwordChangedAt: now,
        });
        await repo.revokeUserSessions(tx, targetId, 'PASSWORD_SET_BY_MEMBER', now);
        await repo.audit(tx, { userId: actorUserId, action: 'team.password_set', targetId, meta });
      });
    },

    /** A soft removal: the account is kept for history but can no longer sign in. */
    async removeMember(actorUserId, targetId, meta) {
      notSelf(actorUserId, targetId, 'You cannot remove yourself from the team');
      const now = clock();
      await db.transaction(async (tx) => {
        await repo.lockMembership(tx);
        await lockActiveMember(tx, targetId);
        if ((await repo.countActiveMembers(tx)) <= 1) {
          throw new AppError(409, 'LAST_MEMBER', 'The team must keep at least one active member');
        }
        await repo.updateUser(tx, targetId, { status: 'DEACTIVATED', deactivatedAt: now });
        await repo.revokeUserSessions(tx, targetId, 'MEMBER_REMOVED', now);
        await repo.audit(tx, {
          userId: actorUserId,
          action: 'team.member_removed',
          targetId,
          meta,
        });
      });
    },
  };
}
