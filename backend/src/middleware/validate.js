import { ValidationError } from '../lib/errors.js';

const PARTS = ['params', 'query', 'body'];

/**
 * Parses request parts with Zod schemas into req.validated.
 * Use z.strictObject so unknown fields are rejected.
 */
export function validate(schemas) {
  return (req, res, next) => {
    const validated = {};
    const errors = [];

    for (const part of PARTS) {
      if (!schemas[part]) continue;
      const result = schemas[part].safeParse(req[part] ?? {});
      if (result.success) {
        validated[part] = result.data;
        continue;
      }
      for (const issue of result.error.issues) {
        errors.push({ field: [part, ...issue.path].join('.'), message: issue.message });
      }
    }

    if (errors.length > 0) return next(new ValidationError(errors));
    req.validated = validated;
    next();
  };
}
