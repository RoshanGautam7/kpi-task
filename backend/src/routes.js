import { Router } from 'express';
import { createTokenService } from './lib/tokens.js';
import { createAccountService } from './modules/auth/account.service.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { createAuthService } from './modules/auth/auth.service.js';
import { healthRoutes } from './modules/health/health.routes.js';

export function createRoutes({ env, db, logger, limits, clock }) {
  const router = Router();
  router.use(healthRoutes({ db, logger, appName: env.APP_NAME }));

  const tokens = createTokenService(env);
  const auth = createAuthService({ db, tokens, clock });
  const account = createAccountService({ db, tokens, clock });
  router.use('/api/v1', authRoutes({ env, service: auth, account, tokens, limits }));
  return router;
}
