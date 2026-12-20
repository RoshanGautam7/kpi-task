import pino from 'pino';

const SENSITIVE_KEYS = [
  'password',
  'currentPassword',
  'newPassword',
  'passwordHash',
  'token',
  'accessToken',
  'refreshToken',
  'tokenHash',
  'csrfToken',
  'sealed',
  'secret',
  'authorization',
  'cookie',
  'DATABASE_URL',
  'connectionString',
];
const SENSITIVE_HEADERS = ['set-cookie', 'x-csrf-token'];

// pino wildcards match exactly one level, so each depth is listed.
const redactPaths = [
  ...SENSITIVE_KEYS.flatMap((key) => [key, `*.${key}`, `*.*.${key}`]),
  ...SENSITIVE_HEADERS.flatMap((name) => [`headers["${name}"]`, `*.headers["${name}"]`]),
];

export function createLogger({ level = 'info', pretty = false, destination } = {}) {
  const options = {
    level,
    redact: { paths: redactPaths, censor: '[redacted]' },
    ...(pretty && { transport: { target: 'pino-pretty', options: { colorize: true } } }),
  };
  return pino(options, destination);
}
