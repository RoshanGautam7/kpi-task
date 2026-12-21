// Held in memory: correct for the single instance used in v1. Nginx adds a coarse limit.
import { rateLimit } from 'express-rate-limit';
import { AppError } from '../lib/errors.js';

const MINUTE = 60_000;

/** Each rule: [maximum requests, window]. Successful logins do not count per account. */
export const DEFAULT_LIMITS = {
  register: { ip: [10, 60 * MINUTE] },
  login: { ip: [30, 15 * MINUTE], account: [10, 15 * MINUTE] },
  forgotPassword: { ip: [10, 60 * MINUTE], account: [3, 60 * MINUTE] },
  resendVerification: { ip: [10, 60 * MINUTE], account: [3, 60 * MINUTE] },
  token: { ip: [20, 15 * MINUTE] },
  refresh: { ip: [120, 15 * MINUTE] },
  changePassword: { ip: [30, 15 * MINUTE], user: [5, 15 * MINUTE] },
  invite: { ip: [60, 60 * MINUTE], user: [20, 60 * MINUTE] },
  acceptInvite: { ip: [20, 60 * MINUTE] },
};

function limiter([limit, windowMs], options = {}) {
  return rateLimit({
    limit,
    windowMs,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (req, res, next) =>
      next(new AppError(429, 'RATE_LIMITED', 'Too many attempts. Try again later.')),
    ...options,
  });
}

/** Returns limiters by IP, by the validated email and by the signed-in user. */
export function createRateLimits({ limits, hashEmail }) {
  const byIp = new Map();
  const byAccount = new Map();
  const byUser = new Map();
  // A rule that is not overridden keeps its secure default.
  for (const [name, rule] of Object.entries({ ...DEFAULT_LIMITS, ...limits })) {
    byIp.set(name, limiter(rule.ip));
    if (rule.account) {
      byAccount.set(
        name,
        limiter(rule.account, {
          keyGenerator: (req) => hashEmail(req.validated.body.email),
          skipSuccessfulRequests: name === 'login',
        }),
      );
    }
    if (rule.user) {
      byUser.set(name, limiter(rule.user, { keyGenerator: (req) => req.auth.userId }));
    }
  }
  return {
    limit: (name) => byIp.get(name),
    limitAccount: (name) => byAccount.get(name),
    limitUser: (name) => byUser.get(name),
  };
}
