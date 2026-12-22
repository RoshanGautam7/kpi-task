import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { requireCsrf, requireOrigin } from '../../middleware/csrf.js';
import { createRateLimits } from '../../middleware/rateLimiter.js';
import { validate } from '../../middleware/validate.js';
import { createAuthController } from './auth.controller.js';
import { schemas } from './auth.validator.js';

/** `logout-all` and everything under `/users/me` require an access token. */
export function authRoutes({ env, service, account, team, tokens, limits }) {
  const controller = createAuthController(service, account, team);
  const { limit, limitAccount, limitUser } = createRateLimits({
    limits,
    hashEmail: tokens.hashEmail,
  });
  const origin = requireOrigin(env.FRONTEND_URL);
  const signedIn = authenticate(service);

  const router = Router();
  router.use(['/auth', '/users/me', '/team'], (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  const post = (path, ...handlers) => router.post(`/auth/${path}`, origin, ...handlers);
  const byEmail = (path, name, schema, handler) =>
    post(path, limit(name), validate(schema), limitAccount(name), handler);

  post('register', limit('register'), validate(schemas.register), controller.register);
  byEmail('login', 'login', schemas.login, controller.login);
  byEmail('forgot-password', 'forgotPassword', schemas.email, controller.forgotPassword);
  byEmail(
    'resend-verification',
    'resendVerification',
    schemas.email,
    controller.resendVerification,
  );
  post('verify-email', limit('token'), validate(schemas.token), controller.verifyEmail);
  post('reset-password', limit('token'), validate(schemas.resetPassword), controller.resetPassword);
  post('refresh', limit('refresh'), validate(schemas.empty), requireCsrf, controller.refresh);
  post('logout', limit('refresh'), validate(schemas.empty), requireCsrf, controller.logout);
  post('logout-all', signedIn, validate(schemas.empty), controller.logoutAll);

  router.get('/auth/status', limit('refresh'), controller.status);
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

  // Invitations: members create, list and revoke; looking up and accepting are
  // public, since the invitee has no account yet.
  post(
    'invitations',
    signedIn,
    limit('invite'),
    validate(schemas.email),
    limitUser('invite'),
    controller.createInvitation,
  );
  post('invitations/lookup', limit('token'), validate(schemas.token), controller.lookupInvitation);
  post(
    'invitations/accept',
    limit('acceptInvite'),
    validate(schemas.acceptInvite),
    controller.acceptInvitation,
  );
  router.get('/auth/invitations', signedIn, validate(schemas.list), controller.listInvitations);
  router.delete(
    '/auth/invitations/:id',
    origin,
    signedIn,
    validate(schemas.invitationId),
    controller.revokeInvitation,
  );

  // Team roster: any member may view the team and remove another member.
  router.get('/team/members', signedIn, controller.listMembers);
  router.delete(
    '/team/members/:id',
    origin,
    signedIn,
    validate(schemas.memberId),
    controller.removeMember,
  );
  return router;
}
