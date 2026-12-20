import { AppError } from '../../lib/errors.js';

export function createHealthService({ db, appName, logger }) {
  return {
    liveness() {
      return { status: 'ok', app: appName };
    },
    async readiness() {
      try {
        await db.ping();
      } catch (error) {
        logger.error({ err: error }, 'Database readiness check failed');
        throw new AppError(503, 'NOT_READY', 'The service is not ready', [
          { field: 'database', message: 'unreachable' },
        ]);
      }
      return { status: 'ready', checks: { database: 'up' } };
    },
  };
}
