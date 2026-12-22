import { expect, test } from '@playwright/test';

const ok = (data) => ({
  status: 200,
  contentType: 'application/json',
  body: JSON.stringify({ success: true, message: 'ok', data }),
});

const me = {
  id: 'me',
  email: 'founder@team.test',
  fullName: 'Founder',
  status: 'ACTIVE',
  emailVerified: true,
};
const mate = { ...me, id: 'mate', email: 'mate@team.test', fullName: 'Team Mate' };

// Runs without a backend: every call the Team page makes is stubbed.
async function stubTeam(page) {
  const api = {
    'auth/status': { setupRequired: false },
    'auth/csrf': { csrfToken: 'test-csrf' },
    'auth/refresh': { accessToken: 'test-access', user: me },
    'team/members': { items: [me, mate] },
    'auth/invitations*': { items: [], meta: { page: 1, pageSize: 100, total: 0 } },
  };
  for (const [path, data] of Object.entries(api)) {
    await page.route(`**/api/v1/${path}`, (route) => route.fulfill(ok(data)));
  }
}

test('a signed-in member sees the team and confirms before removing', async ({ page }, info) => {
  await stubTeam(page);
  await page.goto('/team');

  await expect(page.getByRole('heading', { level: 1, name: 'Team' })).toBeVisible();
  await expect(page.getByText('Team Mate')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Send invite' })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
  await page.screenshot({ path: info.outputPath('team.png'), fullPage: true });

  await page.getByRole('button', { name: 'Remove Team Mate' }).click();
  await expect(page.getByRole('dialog', { name: 'Remove member?' })).toBeVisible();
});
