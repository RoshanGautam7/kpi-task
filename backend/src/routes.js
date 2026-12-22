import { Router } from 'express';
import { authRoutes } from './modules/auth/auth.routes.js';

/**
 * Mounts the API routers under /api/v1. Feature modules are added here as the
 * application is built.
 */
export function createRoutes({ env, service, account, team, tokens }) {
  const router = Router();
  router.use('/api/v1', authRoutes({ env, service, account, team, tokens }));
  return router;
}
