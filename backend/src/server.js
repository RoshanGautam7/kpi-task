import dotenv from 'dotenv';
import { createApp } from './app.js';
import { EnvError, parseEnv } from './config/env.js';
import { createLogger } from './config/logger.js';
import { UnsafeDatabaseRoleError } from './lib/databaseRole.js';
import { createDb } from './lib/db.js';
import { createTokenService } from './lib/tokens.js';
import { createAccountService } from './modules/auth/account.service.js';
import { createAuthService } from './modules/auth/auth.service.js';
import { createTeamService } from './modules/auth/team.service.js';
import { createWorkServices } from './modules/work/index.js';

const HOST = '127.0.0.1';
const SHUTDOWN_TIMEOUT_MS = 10_000;

dotenv.config({ quiet: true });

let env;
try {
  env = parseEnv(process.env);
} catch (error) {
  if (!(error instanceof EnvError)) throw error;
  console.error(error.message);
  process.exit(1);
}

const logger = createLogger({ level: env.LOG_LEVEL, pretty: env.NODE_ENV === 'development' });
const db = createDb(env.DATABASE_URL);
const tokens = createTokenService(env);
const service = createAuthService({ db, tokens });
const account = createAccountService({ db });
const team = createTeamService({ db });
const work = createWorkServices({ db });

const server = createApp({ env, logger, service, account, team, tokens, work }).listen(
  env.PORT,
  HOST,
  (error) => {
    if (error) {
      logger.fatal({ err: error }, 'Server failed to start');
      process.exit(1);
    }
    logger.info(`${env.APP_NAME} API listening on http://${HOST}:${env.PORT}`);
  },
);

// A privileged role stops the process. An unreachable database does not: readiness
// reports it, and repeats this check once the database is back.
db.verifyRole().catch((error) => {
  if (error instanceof UnsafeDatabaseRoleError) {
    logger.fatal(error.message);
    shutdown('unsafe database role', 1);
  } else {
    logger.warn({ err: error }, 'Database role not yet verified');
  }
});

let shuttingDown = false;
function shutdown(reason, exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ reason }, 'Shutting down');

  setTimeout(() => process.exit(1), SHUTDOWN_TIMEOUT_MS).unref();
  server.close(async () => {
    try {
      await db.disconnect();
      process.exit(exitCode);
    } catch (error) {
      logger.error({ err: error }, 'Database disconnect failed');
      process.exit(1);
    }
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (error) => {
  logger.fatal({ err: error }, 'Unhandled rejection');
  shutdown('unhandledRejection', 1);
});
