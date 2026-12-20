import { randomUUID } from 'node:crypto';

// Always generated here: a client-supplied ID could forge log correlation.
export function requestId(req, res, next) {
  req.id = randomUUID();
  res.setHeader('X-Request-Id', req.id);
  next();
}
