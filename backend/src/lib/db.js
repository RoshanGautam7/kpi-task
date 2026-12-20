import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { assertRestrictedRole } from './databaseRole.js';
import { createContextRunner } from './tenant.js';

const CONNECT_TIMEOUT_MS = 3000;
const QUERY_TIMEOUT_MS = 5000;

function createClient(connectionString) {
  const adapter = new PrismaPg({
    connectionString,
    connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
    query_timeout: QUERY_TIMEOUT_MS,
  });
  return new PrismaClient({ adapter });
}

/** Connection for background jobs (role wf_worker). Never use it for a request. */
export function createWorkerDb(connectionString) {
  const client = createClient(connectionString);
  return {
    transaction: (work) => client.$transaction(work),
    disconnect: () => client.$disconnect(),
  };
}

/** Prisma clients are created only in this file. */
export function createDb(connectionString) {
  const client = createClient(connectionString);
  let roleVerified = false;

  async function verifyRole() {
    await assertRestrictedRole(client);
    roleVerified = true;
  }

  return {
    /** Fails when the database is unreachable or the connected role is privileged. */
    async ping() {
      await client.$queryRaw`SELECT 1`;
      if (!roleVerified) await verifyRole();
    },
    verifyRole,
    /**
     * A transaction with no context: only the global identity tables are usable,
     * because Row-Level Security hides everything else. See `identify`.
     */
    transaction: (work) => client.$transaction(work),
    /** The only way to reach tenant or user data. */
    withContext: createContextRunner(client),
    async disconnect() {
      await client.$disconnect();
    },
  };
}
