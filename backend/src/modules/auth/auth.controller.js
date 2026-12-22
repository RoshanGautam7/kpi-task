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
  return {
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
    async csrf(req, res) {
      const issued = await service.issueCsrf(readCookie(req, REFRESH_COOKIE));
      setCsrfCookie(res, issued);
      sendSuccess(res, { csrfToken: issued.csrfToken });
    },
    async me(req, res) {
      sendSuccess(res, { user: await service.currentUser(req.auth.userId) });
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
    async listMembers(req, res) {
      sendSuccess(res, await team.listMembers());
    },
    async addMember(req, res) {
      const member = await team.addMember(req.auth.userId, req.validated.body, requestMeta(req));
      sendSuccess(res, { member }, 'Member added', 201);
    },
    async unlockMember(req, res) {
      await team.unlockMember(req.auth.userId, req.validated.params.id, requestMeta(req));
      sendSuccess(res, {}, 'Account unlocked');
    },
    async setMemberPassword(req, res) {
      await team.setMemberPassword(
        req.auth.userId,
        req.validated.params.id,
        req.validated.body,
        requestMeta(req),
      );
      sendSuccess(res, {}, 'Password set');
    },
    async removeMember(req, res) {
      await team.removeMember(req.auth.userId, req.validated.params.id, requestMeta(req));
      sendSuccess(res, {}, 'Member removed');
    },
  };
}
