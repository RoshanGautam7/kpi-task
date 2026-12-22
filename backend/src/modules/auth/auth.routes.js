import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { requireCsrf, requireOrigin } from '../../middleware/csrf.js';
import { createRateLimits } from '../../middleware/rateLimiter.js';
import { validate } from '../../middleware/validate.js';
import { createAuthController } from './auth.controller.js';
import { schemas } from './auth.validator.js';

/** `logout-all` and everything under `/users/me` and `/team` require an access token. */
export function authRoutes({ env, service, account, team, tokens, limits }) {
  const controller = createAuthController(service, account, team);
  const { limit, limitAccount, limitUser } = createRateLimits({
    limits,
    hashIdentifier: tokens.hashEmail,
  });
  const origin = requireOrigin(env.FRONTEND_URL);
  const signedIn = authenticate(service);

  const router = Router();
  router.use(['/auth', '/users/me', '/team'], (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  const post = (path, ...handlers) => router.post(`/auth/${path}`, origin, ...handlers);

  post('login', limit('login'), validate(schemas.login), limitAccount('login'), controller.login);
  post('refresh', limit('refresh'), validate(schemas.empty), requireCsrf, controller.refresh);
  post('logout', limit('refresh'), validate(schemas.empty), requireCsrf, controller.logout);
  post('logout-all', signedIn, validate(schemas.empty), controller.logoutAll);
  router.get('/auth/csrf', limit('refresh'), controller.csrf);

  router.get('/users/me', signedIn, controller.me);
  router.patch(
    '/users/me/password',
    limit('changePassword'),
    signedIn,
    limitUser('changePassword'),
    validate(schemas.changePassword),
    controller.changePassword,
  );
  router.get('/users/me/sessions', signedIn, validate(schemas.list), controller.sessions);
  router.delete(
    '/users/me/sessions/:sessionId',
    signedIn,
    validate(schemas.sessionId),
    controller.revokeSession,
  );
  router.get('/users/me/login-history', signedIn, validate(schemas.list), controller.loginHistory);

  // Team: every member has the same access.
  router.get('/team/members', signedIn, controller.listMembers);
  router.post(
    '/team/members',
    origin,
    limit('members'),
    signedIn,
    limitUser('members'),
    validate(schemas.addMember),
    controller.addMember,
  );
  router.post(
    '/team/members/:id/unlock',
    origin,
    signedIn,
    validate(schemas.memberId),
    controller.unlockMember,
  );
  router.patch(
    '/team/members/:id/password',
    origin,
    limit('members'),
    signedIn,
    limitUser('members'),
    validate(schemas.memberPassword),
    controller.setMemberPassword,
  );
  router.delete(
    '/team/members/:id',
    origin,
    signedIn,
    validate(schemas.memberId),
    controller.removeMember,
  );
  return router;
}
