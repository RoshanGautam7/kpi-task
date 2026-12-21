import { UnauthorizedError } from '../lib/errors.js';

const BEARER = /^Bearer ([A-Za-z0-9._-]{1,2048})$/;

/** Requires a valid access token whose session and account are still usable. */
export function authenticate(authService) {
  return async (req, res, next) => {
    const token = BEARER.exec(req.get('authorization') ?? '')?.[1];
    const identity = token && (await authService.identifyAccess(token));
    if (!identity) throw new UnauthorizedError();
    req.auth = Object.freeze(identity);
    next();
  };
}
