import { Router } from 'express';

/**
 * Mounts the API routers under /api/v1. Feature modules are added here as the
 * application is rebuilt; for now the router is intentionally empty and any
 * unmatched request falls through to the notFound handler.
 */
export function createRoutes() {
  const router = Router();
  return router;
}
