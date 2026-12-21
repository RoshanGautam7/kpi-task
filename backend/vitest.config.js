import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Integration tests share one database, so files must not run concurrently.
    fileParallelism: false,
    projects: [
      {
        test: {
          name: 'app',
          environment: 'node',
          include: ['tests/{unit,integration,security}/**/*.test.js'],
        },
      },
    ],
  },
});
