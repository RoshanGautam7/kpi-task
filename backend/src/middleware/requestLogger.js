import { pinoHttp } from 'pino-http';

export function requestLogger(logger) {
  return pinoHttp({
    logger,
    genReqId: (req) => req.id,
    // Headers, bodies and query strings can carry secrets, so none are logged.
    serializers: {
      req: ({ id, method, url }) => ({ id, method, path: url.split('?')[0] }),
      res: ({ statusCode }) => ({ statusCode }),
    },
    customLogLevel: (req, res, error) => {
      if (error || res.statusCode >= 500) return 'error';
      if (res.statusCode >= 400) return 'warn';
      return 'info';
    },
  });
}
