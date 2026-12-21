import { defineConfig, devices } from '@playwright/test';

const baseURL = 'http://localhost:5173';
const reuseExistingServer = !process.env.CI;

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
  webServer: [{ command: 'npm run dev', url: baseURL, reuseExistingServer }],
});
