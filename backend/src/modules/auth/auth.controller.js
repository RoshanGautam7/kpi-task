import { sendSuccess } from '../../lib/apiResponse.js';
import {
  clearSessionCookies,
  readCookie,
  REFRESH_COOKIE,
  setCsrfCookie,
  setSessionCookies,
} from '../../lib/cookies.js';

const requestMeta = (req) => ({
  requestId: req.id,
  ipAddress: req.ip,
  userAgent: req.get('user-agent')?.slice(0, 500) ?? null,
});

const cookieCredentials = (req) => ({
  refreshToken: readCookie(req, REFRESH_COOKIE),
  csrfToken: req.get('x-csrf-token'),
});

/** The refresh token goes only into its HttpOnly cookie, never into the body. */
function sendSession(res, { refreshToken, expiresAt, ...body }, message) {
  setSessionCookies(res, { refreshToken, expiresAt, csrfToken: body.csrfToken });
  sendSuccess(res, body, message);
}

export function createAuthController(service, account, team) {
  const accepted = (res, message) => sendSuccess(res, {}, message, 202);

  return {
    async register(req, res) {
      await service.register(req.validated.body, requestMeta(req));
      accepted(res, 'Check your email to continue');
    },
    async login(req, res) {
      sendSession(res, await service.login(req.validated.body, requestMeta(req)), 'Signed in');
    },
    async refresh(req, res) {
      try {
        const session = await service.refresh(cookieCredentials(req), requestMeta(req));
        sendSession(res, session, 'Session refreshed');
      } catch (error) {
        if (error.code === 'SESSION_INVALID') clearSessionCookies(res);
        throw error;
      }
    },
    async logout(req, res) {
      await service.logout(cookieCredentials(req), requestMeta(req));
      clearSessionCookies(res);
      sendSuccess(res, {}, 'Signed out');
    },
    async logoutAll(req, res) {
      await service.logoutAll(req.auth.userId, requestMeta(req));
      clearSessionCookies(res);
      sendSuccess(res, {}, 'Signed out everywhere');
    },
    async verifyEmail(req, res) {
      await service.verifyEmail(req.validated.body, requestMeta(req));
      sendSuccess(res, {}, 'Email verified');
    },
    async resendVerification(req, res) {
      await service.resendVerification(req.validated.body);
      accepted(res, 'If that account needs verification, an email is on its way');
    },
    async forgotPassword(req, res) {
      await service.forgotPassword(req.validated.body);
      accepted(res, 'If that account exists, a reset email is on its way');
    },
    async resetPassword(req, res) {
      await service.resetPassword(req.validated.body, requestMeta(req));
      clearSessionCookies(res);
      sendSuccess(res, {}, 'Password changed. Sign in again.');
    },
    async csrf(req, res) {
      const issued = await service.issueCsrf(readCookie(req, REFRESH_COOKIE));
      setCsrfCookie(res, issued);
      sendSuccess(res, { csrfToken: issued.csrfToken });
    },
    async changePassword(req, res) {
      await account.changePassword(req.auth, req.validated.body, requestMeta(req));
      sendSuccess(res, {}, 'Password changed. Other devices were signed out.');
    },
    async sessions(req, res) {
      sendSuccess(res, await account.listSessions(req.auth, req.validated.query));
    },
    async revokeSession(req, res) {
      const { sessionId } = req.validated.params;
      await account.revokeSession(req.auth.userId, sessionId, requestMeta(req));
      if (sessionId === req.auth.sessionId) clearSessionCookies(res);
      sendSuccess(res, {}, 'Session ended');
    },
    async loginHistory(req, res) {
      sendSuccess(res, await account.loginHistory(req.auth.userId, req.validated.query));
    },
    async status(req, res) {
      sendSuccess(res, await service.setupState());
    },
    async me(req, res) {
      sendSuccess(res, { user: await service.currentUser(req.auth.userId) });
    },
    async createInvitation(req, res) {
      const invitation = await service.createInvitation(
        req.validated.body,
        req.auth.userId,
        requestMeta(req),
      );
      sendSuccess(res, { invitation }, 'Invitation sent', 201);
    },
    async listInvitations(req, res) {
      sendSuccess(res, await service.listInvitations(req.validated.query));
    },
    async revokeInvitation(req, res) {
      await service.revokeInvitation(req.auth.userId, req.validated.params.id, requestMeta(req));
      sendSuccess(res, {}, 'Invitation revoked');
    },
    async lookupInvitation(req, res) {
      sendSuccess(res, await service.lookupInvitation(req.validated.body));
    },
    async listMembers(req, res) {
      sendSuccess(res, await team.listMembers());
    },
    async removeMember(req, res) {
      await team.removeMember(req.auth.userId, req.validated.params.id, requestMeta(req));
      sendSuccess(res, {}, 'Member removed');
    },
    async acceptInvitation(req, res) {
      sendSession(
        res,
        await service.acceptInvitation(req.validated.body, requestMeta(req)),
        'Welcome to the team',
      );
    },
  };
}
