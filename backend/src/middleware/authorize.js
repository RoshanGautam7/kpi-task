// Account-level checks; use after `authenticate`. Workspace and project permissions
// arrive with the permission service in Phase 4.
import { ForbiddenError, NotFoundError, UnauthorizedError } from '../lib/errors.js';

export function requireVerifiedEmail(req, res, next) {
  if (!req.auth) throw new UnauthorizedError();
  if (!req.auth.emailVerified) {
    throw new ForbiddenError('Verify your email address first', 'EMAIL_NOT_VERIFIED');
  }
  next();
}

/** Platform routes are hidden from everyone else. */
export function requirePlatformAdmin(req, res, next) {
  if (!req.auth) throw new UnauthorizedError();
  if (!req.auth.isPlatformAdmin) throw new NotFoundError('Route not found');
  next();
}
