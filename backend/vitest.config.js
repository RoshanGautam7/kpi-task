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
    ],
  },
});
