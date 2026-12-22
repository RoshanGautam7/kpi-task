import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { assertRestrictedRole } from './databaseRole.js';

const CONNECT_TIMEOUT_MS = 3000;
const QUERY_TIMEOUT_MS = 5000;

function createClient(connectionString) {
  const adapter = new PrismaPg({
    connectionString,
    // The adapter reads and writes timestamps as UTC whatever the server's
    // timezone is, so the session has to be UTC too.
    options: '-c TimeZone=UTC',
    connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
    query_timeout: QUERY_TIMEOUT_MS,
  });
  return new PrismaClient({ adapter });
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
    transaction: (work) => client.$transaction(work),
    async disconnect() {
      await client.$disconnect();
    },
  };
}
