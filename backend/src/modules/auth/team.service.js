// The team roster: listing members and removing one. A single team with equal
// permissions, so any member may remove any other member — but never themselves,
// and the team must always keep at least one active member. Removal is a soft
// deactivation that also ends the member's sessions, so access stops at once
// (login, refresh and every request already gate on an ACTIVE status).
import { AppError, ForbiddenError, NotFoundError } from '../../lib/errors.js';
import { authRepository as repo } from './auth.repository.js';

const publicMember = (user) => ({
  id: user.id,
  email: user.email,
  fullName: user.fullName,
  avatarUrl: user.avatarUrl,
  status: user.status,
  emailVerified: Boolean(user.emailVerifiedAt),
  createdAt: user.createdAt,
});

export function createTeamService({ db, clock = () => new Date() }) {
  return {
    async listMembers() {
      const members = await db.transaction((tx) => repo.listMembers(tx));
      return { items: members.map(publicMember) };
    },

    async removeMember(actorUserId, targetId, meta) {
      if (actorUserId === targetId) {
        throw new ForbiddenError('You cannot remove yourself from the team', 'CANNOT_REMOVE_SELF');
      }
      const now = clock();
      await db.transaction(async (tx) => {
        await repo.lockMembership(tx);
        const target = await repo.lockUser(tx, targetId);
        if (!target || target.status !== 'ACTIVE') {
          throw new NotFoundError('Member not found');
        }
        if ((await repo.countActiveMembers(tx)) <= 1) {
          throw new AppError(409, 'LAST_MEMBER', 'The team must keep at least one active member');
        }
        await repo.updateUser(tx, targetId, { status: 'DEACTIVATED', deactivatedAt: now });
        await repo.revokeUserSessions(tx, targetId, 'MEMBER_REMOVED', now);
        // Invitations they sent must not outlive their access.
        await repo.revokeInvitationsSentBy(tx, targetId, now);
        await repo.audit(tx, {
          userId: actorUserId,
          action: 'team.member_removed',
          meta,
          targetId,
        });
      });
    },
  };
}
