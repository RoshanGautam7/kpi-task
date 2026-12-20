import dotenv from 'dotenv';
import { defineConfig } from 'prisma/config';

dotenv.config({ quiet: true });

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // Only migrations use this connection (role wf_migrator). Client generation needs
  // no database, so a missing URL must not fail it.
  datasource: { url: process.env.MIGRATION_DATABASE_URL ?? '' },
});
