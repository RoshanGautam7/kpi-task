import { z } from 'zod';

const PLACEHOLDER = /change-?me|password|example|secret|^postgres$/i;
const MIN_PRODUCTION_PASSWORD = 16;
export const SECRET_NAMES = [
  'JWT_ACCESS_SECRET',
  'REFRESH_TOKEN_PEPPER',
  'CSRF_SECRET',
  'MAIL_ENCRYPTION_KEY',
];

const databaseUrl = z.url({ protocol: /^postgres(ql)?$/ });
const secret = z.string().min(32, 'must be at least 32 characters');

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    APP_NAME: z.string().trim().min(1).max(80).default('WorkFlow CRM'),
    DATABASE_URL: databaseUrl,
    WORKER_DATABASE_URL: databaseUrl,
    FRONTEND_URL: z
      .url({ protocol: /^https?$/ })
      .refine((value) => URL.parse(value)?.origin === value, 'must be an origin without a path'),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    ...Object.fromEntries(SECRET_NAMES.map((name) => [name, secret])),
    MAIL_TRANSPORT: z.enum(['smtp', 'file']).default('file'),
    MAIL_FROM: z.string().trim().min(3).max(200).default('no-reply@localhost'),
    SMTP_URL: z.url({ protocol: /^smtps?$/ }).optional(),
  })
  .superRefine((env, ctx) => {
    const fail = (name, message) => ctx.addIssue({ code: 'custom', path: [name], message });
    // This also runs when a field above failed. Throwing here would print raw
    // values, which can contain secrets.
    const values = SECRET_NAMES.map((name) => env[name]).filter(Boolean);
    if (new Set(values).size !== values.length) {
      fail('JWT_ACCESS_SECRET', 'each secret must be different');
    }
    if (env.MAIL_TRANSPORT === 'smtp' && !env.SMTP_URL) fail('SMTP_URL', 'is required for smtp');
    if (env.NODE_ENV !== 'production') return;

    for (const name of ['DATABASE_URL', 'WORKER_DATABASE_URL']) {
      const password = URL.parse(env[name])?.password ?? '';
      if (password.length < MIN_PRODUCTION_PASSWORD || PLACEHOLDER.test(password)) {
        fail(
          name,
          `needs a non-example password of at least ${MIN_PRODUCTION_PASSWORD} characters`,
        );
      }
    }
    for (const name of SECRET_NAMES) {
      if (PLACEHOLDER.test(env[name] ?? '')) fail(name, 'must not be an example value');
    }
    if (env.MAIL_TRANSPORT !== 'smtp') fail('MAIL_TRANSPORT', 'must be smtp');
    if (!env.FRONTEND_URL?.startsWith('https://')) fail('FRONTEND_URL', 'must use https');
  });

export class EnvError extends Error {
  constructor(issues) {
    // Names and reasons only: values may be secrets.
    const lines = issues.map((issue) => `  ${issue.path.join('.')}: ${issue.message}`);
    super(`Invalid environment configuration:\n${lines.join('\n')}`);
    this.name = 'EnvError';
  }
}

export function parseEnv(source) {
  const result = schema.safeParse(source);
  if (!result.success) throw new EnvError(result.error.issues);
  return Object.freeze(result.data);
}
