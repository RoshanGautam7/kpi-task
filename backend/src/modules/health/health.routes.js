import { Router } from 'express';
import { createHealthController } from './health.controller.js';
import { createHealthService } from './health.service.js';

/** Public by design: used by monitoring and reveals no sensitive detail. */
export function healthRoutes(dependencies) {
  const controller = createHealthController(createHealthService(dependencies));
  const router = Router();

  router.get('/healthz', controller.liveness);
  router.get('/readyz', controller.readiness);
  return router;
}
