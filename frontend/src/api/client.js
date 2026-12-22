import { z } from 'zod';

const TIMEOUT_MS = 10_000;

const envelope = z.discriminatedUnion('success', [
  z.object({ success: z.literal(true), message: z.string(), data: z.unknown() }),
  z.object({
    success: z.literal(false),
    message: z.string(),
    code: z.string(),
    errors: z.array(z.unknown()).default([]),
    requestId: z.string().optional(),
  }),
]);

export class ApiError extends Error {
  constructor({ status, code, message, errors = [], requestId }) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.errors = errors;
    this.requestId = requestId;
  }
}

/** Calls the API and returns the validated `data` of a success envelope. */
export async function apiRequest(
  path,
  { schema, signal, headers, timeoutMs = TIMEOUT_MS, ...init } = {},
) {
  const timeout = AbortSignal.timeout(timeoutMs);
  let response;
  try {
    response = await fetch(path, {
      ...init,
      headers: { Accept: 'application/json', ...headers },
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
  } catch (error) {
    // A caller's own cancellation is not a failure to report.
    if (signal?.aborted) throw error;
    throw new ApiError({
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'The server could not be reached',
    });
  }

  const badResponse = () =>
    new ApiError({
      status: response.status,
      code: 'BAD_RESPONSE',
      message: 'The server sent an unexpected response',
    });

  const parsed = envelope.safeParse(await response.json().catch(() => null));
  if (!parsed.success) throw badResponse();
  if (!parsed.data.success) throw new ApiError({ status: response.status, ...parsed.data });
  if (!schema) return parsed.data.data;

  const data = schema.safeParse(parsed.data.data);
  if (!data.success) throw badResponse();
  return data.data;
}
