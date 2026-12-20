import { expect, test } from '@playwright/test';

const THEMES = ['light', 'dark'];
const PAGES = ['/', '/does-not-exist'];

const horizontalOverflow = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

function collectErrors(page) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  return errors;
}

test('shows the real API and database as healthy', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByText('Running', { exact: true })).toBeVisible();
  await expect(page.getByText('Connected', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Check again' }).click();
  await expect(page.getByText('All services are running').first()).toBeVisible();
});

for (const theme of THEMES) {
  for (const path of PAGES) {
    test(`${path} renders cleanly in ${theme} theme`, async ({ page }, testInfo) => {
      const errors = collectErrors(page);
      await page.addInitScript((value) => localStorage.setItem('theme', value), theme);
      await page.goto(path);

      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await expect(page.getByRole('heading').first()).toBeVisible();
      if (path === '/') await expect(page.getByText('Connected')).toBeVisible();
      expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
      expect(errors).toEqual([]);

      const name = `${testInfo.project.name}-${theme}-${path.slice(1).replace('/', '-') || 'status'}.png`;
      await page.screenshot({ path: testInfo.outputPath(name), fullPage: true });
    });
  }
}

test('remembers the chosen theme after reload', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /^Theme:/ }).click();
  await page.getByRole('menuitemradio', { name: 'Dark' }).click();
  await page.reload();

  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});
