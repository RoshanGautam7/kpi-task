import { NotFoundError } from '../lib/errors.js';

export function notFound(req, res, next) {
  next(new NotFoundError('Route not found'));
}
