import express from 'express';
import helmet from 'helmet';
import { createCors } from './config/cors.js';
import { errorHandler } from './middleware/errorHandler.js';
import { notFound } from './middleware/notFound.js';
import { requestId } from './middleware/requestId.js';
import { requestLogger } from './middleware/requestLogger.js';
import { createRoutes } from './routes.js';

const BODY_LIMIT = '100kb';

/** `limits` and `clock` exist for tests; production uses the secure defaults. */
export function createApp({ env, db, logger, limits, clock }) {
  const app = express();
  // Only Nginx on the same host may set forwarded headers.
  app.set('trust proxy', 'loopback');

  app.use(requestId);
  app.use(requestLogger(logger));
  app.use(helmet());
  app.use(createCors(env));
  app.use(express.json({ limit: BODY_LIMIT }));
  app.use(createRoutes({ env, db, logger, limits, clock }));
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
