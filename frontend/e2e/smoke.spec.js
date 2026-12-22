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

const ok = (data) => ({
  status: 200,
  contentType: 'application/json',
  body: JSON.stringify({ success: true, message: 'ok', data }),
});

// This suite runs without a backend, so stub the session bootstrap. Each reply is
// HTTP 200 (no failed-request console noise); a success:false refresh simply means
// "no session", which lands an unauthenticated visitor on the sign-in screen.
async function stubAuth(page) {
  await page.route('**/api/v1/auth/csrf', (route) => route.fulfill(ok({ csrfToken: 'test-csrf' })));
  await page.route('**/api/v1/auth/refresh', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: false, message: 'No session', code: 'SESSION_INVALID' }),
    }),
  );
}

for (const theme of THEMES) {
  test(`sign-in renders cleanly in the ${theme} theme`, async ({ page }) => {
    const errors = collectErrors(page);
    await stubAuth(page);
    await page.addInitScript((value) => localStorage.setItem('theme', value), theme);
    await page.goto('/');

    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    await expect(page.getByRole('heading', { level: 1, name: 'Welcome back' })).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });
}

test('the password can be revealed and hidden again', async ({ page }) => {
  await stubAuth(page);
  await page.goto('/login');

  const password = page.getByLabel('Password', { exact: true });
  await password.fill('typed-secret');
  await expect(password).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: 'Show password' }).click();
  await expect(password).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Hide password' }).click();
  await expect(password).toHaveAttribute('type', 'password');
});
