import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'app',
          environment: 'node',
          include: ['tests/{unit,integration,security}/**/*.test.js'],
        },
      },
      {
        // Needs the PostgreSQL container and `npm run db:setup`. Fails, never skips, without them.
        test: {
          name: 'database',
          environment: 'node',
          include: ['tests/database/**/*.test.js'],
          globalSetup: ['tests/database/setup.js'],
          fileParallelism: false,
          testTimeout: 30_000,
          hookTimeout: 60_000,
        },
      },
    ],
  },
});
