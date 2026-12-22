import { Router } from 'express';
import { authRoutes } from './modules/auth/auth.routes.js';
import { workRoutes } from './modules/work/work.routes.js';

/**
 * Mounts the API routers under /api/v1. Feature modules are added here as the
 * application is built.
 */
export function createRoutes({ env, service, account, team, tokens, work }) {
  const router = Router();
  router.use('/api/v1', authRoutes({ env, service, account, team, tokens }));
  router.use('/api/v1', workRoutes({ env, auth: service, work }));
  return router;
}
