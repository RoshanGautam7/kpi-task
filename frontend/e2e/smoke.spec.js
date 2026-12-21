import { expect, test } from '@playwright/test';

const THEMES = ['light', 'dark'];

const horizontalOverflow = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

function collectErrors(page) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  return errors;
}

for (const theme of THEMES) {
  test(`home renders cleanly in the ${theme} theme`, async ({ page }) => {
    const errors = collectErrors(page);
    await page.addInitScript((value) => localStorage.setItem('theme', value), theme);
    await page.goto('/');

    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });
}
