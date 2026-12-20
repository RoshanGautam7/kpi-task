// The whole account journey through the real application. Mail is read from the
// development file mailbox, so the API must run with MAIL_TRANSPORT=file.
import { randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const MAILBOX = path.resolve(import.meta.dirname, '../../backend/.mail');
const FIRST = 'correct horse battery staple';
const SECOND = 'an entirely different passphrase';
const THIRD = 'one more unrelated passphrase';

async function emailedLink(email, route) {
  let link;
  await expect
    .poll(
      async () => {
        for (const file of await readdir(MAILBOX).catch(() => [])) {
          const text = await readFile(path.join(MAILBOX, file), 'utf8');
          if (!text.startsWith(`To: ${email}\n`)) continue;
          link = new RegExp(`/${route}#token=[A-Za-z0-9_-]+`).exec(text)?.[0] ?? link;
        }
        return link;
      },
      { timeout: 20_000 },
    )
    .toBeTruthy();
  return link;
}

const overflow = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

async function signIn(page, email, password) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

test('register, verify, sign in, manage the session and reset the password', async ({ page }) => {
  test.setTimeout(90_000);
  const email = `${randomUUID()}@e2e.test`;
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const heading = (name) => page.getByRole('heading', { name, exact: true });

  await page.goto('/account/security');
  await expect(heading('Sign in')).toBeVisible();

  await page.getByRole('link', { name: 'Create an account' }).click();
  await page.getByLabel('Full name').fill('End To End');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(FIRST);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(heading('Check your email')).toBeVisible();

  await page.goto(await emailedLink(email, 'verify-email'));
  await page.getByRole('button', { name: 'Verify email' }).click();
  await expect(heading('Email verified')).toBeVisible();
  expect(page.url()).not.toContain('token');

  await page.getByRole('link', { name: 'Go to sign in' }).click();
  await signIn(page, email, FIRST);
  await expect(heading('Security')).toBeVisible();
  await expect(page.getByText('This device')).toBeVisible();
  await expect(page.getByText('Signed in', { exact: true })).toBeVisible();
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  await page.screenshot({ path: test.info().outputPath('security.png'), fullPage: true });

  // The cookie restores the session; nothing secret is stored where scripts can keep it.
  await page.reload();
  await expect(page.getByText('This device')).toBeVisible();
  const readable = await page.evaluate(() => JSON.stringify({ ...localStorage }) + document.cookie);
  expect(readable).not.toContain('wf_refresh');
  expect(readable).not.toContain('eyJ');

  await page.getByLabel('Current password').fill(FIRST);
  await page.getByLabel('New password').fill(SECOND);
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByText('Password changed').first()).toBeVisible();

  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(heading('Sign in')).toBeVisible();
  await page.goto('/account/security');
  await expect(heading('Sign in')).toBeVisible();

  await page.getByRole('link', { name: 'Forgot password?' }).click();
  await expect(heading('Reset your password')).toBeVisible();
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await page.goto(await emailedLink(email, 'reset-password'));
  await page.getByLabel('New password').fill(THIRD);
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(heading('Password changed')).toBeVisible();

  await page.getByRole('link', { name: 'Sign in' }).click();
  await signIn(page, email, THIRD);
  await expect(heading('Security')).toBeVisible();
  await page.getByRole('button', { name: 'Sign out everywhere' }).click();
  await expect(heading('Sign in')).toBeVisible();
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});
