import { CSRF_COOKIE, readCookie, REFRESH_COOKIE } from '../lib/cookies.js';
import { ForbiddenError } from '../lib/errors.js';
import { safeEqual } from '../lib/tokens.js';

/** Browsers send Origin on cross-site and same-site POSTs; it must be our application. */
export function requireOrigin(frontendUrl) {
  return (req, res, next) => {
    if (req.get('origin') !== frontendUrl) {
      throw new ForbiddenError('Request origin is not allowed', 'ORIGIN_NOT_ALLOWED');
    }
    next();
  };
}

/**
 * Double submit for cookie-authenticated routes: the header must repeat the cookie.
 * The service additionally checks the token's signature against the session.
 */
export function requireCsrf(req, res, next) {
  // With no session cookie there is nothing a forged request could act on.
  if (!readCookie(req, REFRESH_COOKIE)) return next();

  const cookie = readCookie(req, CSRF_COOKIE);
  const header = req.get('x-csrf-token');
  if (!cookie || !header || !safeEqual(cookie, header)) {
    throw new ForbiddenError('The security token is missing or invalid', 'CSRF_INVALID');
  }
  next();
}
