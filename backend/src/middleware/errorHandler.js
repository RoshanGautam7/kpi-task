import { sendError } from '../lib/apiResponse.js';
import { AppError } from '../lib/errors.js';

const BODY_ERRORS = {
  'entity.parse.failed': { code: 'INVALID_JSON', message: 'The request body is not valid JSON' },
  'entity.too.large': { code: 'PAYLOAD_TOO_LARGE', message: 'The request body is too large' },
};

function toResponse(error) {
  if (error instanceof AppError) return error;

  const status = error.status ?? error.statusCode;
  if (status >= 400 && status < 500) {
    const known = BODY_ERRORS[error.type] ?? {
      code: 'BAD_REQUEST',
      message: 'The request could not be processed',
    };
    return { status, ...known };
  }
  return { status: 500, code: 'INTERNAL_ERROR', message: 'Something went wrong' };
}

// Express identifies error handlers by their four parameters.
export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);

  const response = toResponse(error);
  if (response.status >= 500) req.log?.error({ err: error }, 'Request failed');
  sendError(res, response);
}
