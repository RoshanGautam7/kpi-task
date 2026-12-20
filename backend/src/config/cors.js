import cors from 'cors';

export function createCors(env) {
  // An array makes the header appear only for a matching origin.
  return cors({ origin: [env.FRONTEND_URL], credentials: true });
}
