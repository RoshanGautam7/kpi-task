import { defineConfig, devices } from '@playwright/test';

const baseURL = 'http://localhost:5173';
const reuseExistingServer = !process.env.CI;

// Runs against the real API and database: start the database first (npm run db:up).
export default defineConfig({
  testDir: './e2e',
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: [
    {
      command: 'npm start',
      cwd: '../backend',
      url: 'http://127.0.0.1:4000/healthz',
      reuseExistingServer,
    },
    { command: 'npm run dev', url: baseURL, reuseExistingServer },
  ],
});
