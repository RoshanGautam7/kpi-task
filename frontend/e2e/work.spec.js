import { expect, test } from '@playwright/test';

// Runs without a backend: every call these pages make is stubbed.
const ok = (data) => ({
  status: 200,
  contentType: 'application/json',
  body: JSON.stringify({ success: true, message: 'ok', data }),
});

const me = {
  id: 'me',
  email: 'founder@team.test',
  username: 'founder',
  fullName: 'Founder',
  status: 'ACTIVE',
  active: true,
};

const teammate = { ...me, id: 'mate', username: 'mate', fullName: 'Team Mate' };

// On the team, but not on the project.
const outsider = { ...me, id: 'out', username: 'outsider', fullName: 'Not On Project' };

const task = (id, title, extra) => ({
  id,
  number: Number(id.slice(1)),
  title,
  description: '',
  status: 'PENDING',
  priority: 'MEDIUM',
  dueDate: '2030-01-10',
  completedAt: null,
  archived: false,
  project: { id: 'p1', name: 'Website relaunch', archived: false },
  createdBy: me,
  assignees: [me],
  checklist: { done: 0, total: 0 },
  attachmentCount: 0,
  ...extra,
});
const tasks = [
  task('t1', 'Draft the home page copy', { status: 'IN_PROGRESS', priority: 'HIGH' }),
  task('t2', 'A rather long task title that has to wrap or truncate on a narrow phone screen'),
];
const project = {
  id: 'p1',
  name: 'Website relaunch',
  description: 'New marketing site.',
  status: 'ACTIVE',
  priority: 'HIGH',
  startDate: null,
  dueDate: '2030-02-01',
  archived: false,
  members: [me, teammate],
  deletable: true,
  extensions: [
    {
      id: 'x1',
      from: '2030-01-20',
      to: '2030-02-01',
      note: 'The client added a booking page',
      by: me,
      createdAt: '2030-01-05T10:00:00.000Z',
    },
  ],
  progress: { total: 2, completed: 0, percent: 0 },
};
const page1 = (items) => ({ items, page: 1, pageSize: 20, total: items.length });

async function stubWork(page) {
  await page.route('**/api/v1/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1/', '');
    const replies = {
      'auth/csrf': { csrfToken: 'test-csrf' },
      'auth/refresh': { accessToken: 'test-access', user: me },
      'team/members': { items: [me, teammate, outsider] },
      'checkins/heartbeat': null,
      'meetings/overview': {
        ongoing: {
          id: 'm2',
          day: '2030-01-10',
          startedAt: '2030-01-10T04:15:00.000Z',
          startedBy: teammate,
        },
        upcoming: [{ id: 'n1', day: '2030-01-10', reason: 'At the doctor', person: teammate }],
        summary: [me, teammate].map((person) => ({
          person,
          attended: 1,
          missed: 0,
          missedWithReason: 0,
        })),
      },
      meetings: page1([
        {
          id: 'm1',
          day: '2030-01-03',
          startedAt: '2030-01-03T04:15:00.000Z',
          endedAt: '2030-01-03T05:00:00.000Z',
          notes: 'Planned the launch',
          startedBy: me,
          attended: [me],
          missed: [{ person: teammate, reason: 'Travelling', toldAfterwards: false }],
        },
      ]),
      absences: null,
      checkins: {
        period: 'today',
        from: '2030-01-10',
        to: '2030-01-10',
        people: [
          {
            person: me,
            online: false,
            // 09:15 and 17:40 in Nepal.
            lastSeenAt: '2030-01-10T11:55:00.000Z',
            lastLoginAt: '2030-01-10T03:30:00.000Z',
            activeSeconds: 8040,
            days: [
              {
                day: '2030-01-10',
                firstSeenAt: '2030-01-10T03:30:00.000Z',
                lastSeenAt: '2030-01-10T11:55:00.000Z',
                activeSeconds: 8040,
              },
            ],
          },
        ],
      },
      kpi: {
        period: 'month',
        from: '2030-01-01',
        to: '2030-01-31',
        team: { onTime: 3, late: 1, overdue: 0, pending: 2, noDueDate: 0, rate: 75 },
        people: [
          {
            person: me,
            onTime: 3,
            late: 1,
            overdue: 0,
            pending: 2,
            noDueDate: 0,
            rate: 75,
            missed: [
              {
                id: 't1',
                number: 1,
                title: 'Draft the home page copy',
                projectName: 'Website relaunch',
                dueDate: '2030-01-10',
                completedOn: '2030-01-12',
                daysLate: 2,
              },
            ],
          },
          {
            person: outsider,
            onTime: 0,
            late: 0,
            overdue: 0,
            pending: 0,
            noDueDate: 0,
            rate: null,
            missed: [],
          },
        ],
      },
      dashboard: {
        counts: { open: 2, overdue: 0, dueSoon: 1, completed: 0, activeProjects: 1 },
        upcoming: tasks,
        projects: [project],
        workload: [{ person: me, open: 2, overdue: 0 }],
        activity: [
          {
            id: 'a1',
            action: 'task.created',
            createdAt: '2030-01-01T10:00:00.000Z',
            actor: me,
            project,
            task: tasks[0],
            detail: null,
          },
        ],
      },
      projects: page1([project]),
      'projects/p1': { project },
      tasks: page1(tasks),
      'tasks/t1': {
        task: {
          ...tasks[0],
          checklistItems: [],
          extensions: [],
          comments: [],
          activity: [],
          attachments: [
            {
              id: 'f1',
              name: 'a-very-long-file-name-for-the-marketing-brief-final-version.pdf',
              size: 2048,
              uploadedBy: me,
            },
          ],
        },
      },
    };
    return route.fulfill(ok(replies[path] ?? {}));
  });
}

const overflow = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.beforeEach(async ({ page }) => {
  await stubWork(page);
});

for (const [name, path, landmark] of [
  ['dashboard', '/', 'Your next tasks'],
  ['projects', '/projects', 'Website relaunch'],
  ['my-tasks', '/tasks', 'Draft the home page copy'],
  ['project', '/projects/p1', 'Draft the home page copy'],
]) {
  test(`${name} renders without sideways scrolling`, async ({ page }, info) => {
    await page.goto(path);
    await expect(page.getByText(landmark).first()).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: info.outputPath(`${name}.png`), fullPage: true });
  });
}

test('a task opens from a list and can be linked to', async ({ page }) => {
  await page.goto('/tasks');
  await page.getByRole('button', { name: 'Draft the home page copy' }).click();
  await expect(page).toHaveURL(/task=t1/);
  await expect(page.getByRole('dialog').getByLabel('Title')).toHaveValue(tasks[0].title);
});

test('a project task offers only the people on the project', async ({ page }) => {
  await page.goto('/projects/p1');
  await page.getByRole('button', { name: 'New task' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('checkbox', { name: 'Team Mate' })).not.toBeChecked();
  await expect(dialog.getByRole('checkbox', { name: 'Not On Project' })).toHaveCount(0);
  // Signed in as Founder, who cannot assign themselves.
  await expect(dialog.getByRole('checkbox', { name: 'Founder' })).toHaveCount(0);
});

test('a personal task offers the whole team', async ({ page }) => {
  await page.goto('/tasks');
  await page.getByRole('button', { name: 'New task' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Select all' }).click();
  await expect(dialog.getByRole('checkbox', { name: 'Not On Project' })).toBeChecked();
  await expect(dialog.getByRole('checkbox', { name: 'Founder' })).toHaveCount(0);
});

test('a new task can carry checklist steps and a file', async ({ page }) => {
  await page.goto('/tasks');
  await page.getByRole('button', { name: 'New task' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Title').fill('Order chairs');
  await dialog.getByLabel('New checklist item').fill('Get two quotes');
  await dialog.getByLabel('New checklist item').press('Enter');
  await dialog.getByLabel('Add files').setInputFiles({
    name: 'quote.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('quote'),
  });
  await expect(dialog.getByText('quote.txt')).toBeVisible();

  const created = page.waitForRequest((request) => request.method() === 'POST');
  await dialog.getByRole('button', { name: 'Create task' }).click();
  expect((await created).postDataJSON()).toMatchObject({
    title: 'Order chairs',
    checklist: ['Get two quotes'],
  });
});

test('an attached file can be downloaded under its own name', async ({ page }) => {
  await page.goto('/tasks?task=t1');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /^Download / }).click();
  expect((await download).suggestedFilename()).toBe(
    'a-very-long-file-name-for-the-marketing-brief-final-version.pdf',
  );
});

test('deleting a task asks first', async ({ page }) => {
  await page.goto('/tasks?task=t1');
  const dialog = page.getByRole('dialog');
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  await dialog.getByRole('button', { name: 'Delete task' }).click();

  const asked = [];
  page.on('request', (request) => {
    if (request.url().endsWith('/tasks/t1')) asked.push(request.method());
  });
  await dialog.getByRole('button', { name: 'Delete permanently' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.waitForLoadState('networkidle');
  // Once it is gone it is not asked for again.
  expect(asked).toEqual(['DELETE']);
});

test('deleting a project asks first', async ({ page }) => {
  await page.goto('/projects/p1');
  await page.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('dialog', { name: 'Delete project?' })).toBeVisible();

  const deleted = page.waitForRequest((request) => request.method() === 'DELETE');
  await page.getByRole('button', { name: 'Delete permanently' }).click();
  expect((await deleted).url()).toContain('/projects/p1');
  await expect(page).toHaveURL(/\/projects$/);
});

test('the KPI page shows who missed a deadline', async ({ page }) => {
  await page.goto('/kpi');
  await expect(page.getByRole('list', { name: 'Team totals' })).toContainText('75%');
  await page.getByRole('button', { name: '1 missed deadline' }).click();
  await expect(page.getByText('finished 2 days late')).toBeVisible();
  expect(await overflow(page)).toBeLessThanOrEqual(0);

  await page.getByRole('button', { name: 'Draft the home page copy' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('a new project does not offer your own name', async ({ page }) => {
  await page.goto('/projects');
  await page.getByRole('button', { name: 'New project' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('checkbox', { name: 'Team Mate' })).not.toBeChecked();
  await expect(dialog.getByRole('checkbox', { name: 'Founder' })).toHaveCount(0);
});

test.describe('on a device set to another timezone', () => {
  test.use({ timezoneId: 'America/New_York' });

  test('check-ins are shown in Nepal time, and opening the app signals', async ({ page }) => {
    const signal = page.waitForRequest((request) => request.url().endsWith('/checkins/heartbeat'));
    await page.goto('/checkins');
    expect((await signal).method()).toBe('POST');

    await expect(page.getByText('2h 14m')).toBeVisible();
    await expect(page.getByText(/Checked in 9:15.AM to 5:40.PM/)).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });
});

test('a meeting is ended by ticking who attended', async ({ page }) => {
  await page.goto('/meetings');
  await expect(page.getByText('Travelling')).toBeVisible();
  expect(await overflow(page)).toBeLessThanOrEqual(0);

  await page.getByRole('button', { name: 'End meeting' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('Said they can’t make it: At the doctor')).toBeVisible();
  await dialog.getByRole('checkbox', { name: 'Founder' }).check();

  const ended = page.waitForRequest((request) => request.url().endsWith('/meetings/m2/end'));
  await dialog.getByRole('button', { name: 'Save meeting' }).click();
  expect((await ended).postDataJSON()).toEqual({ attendeeIds: ['me'], notes: '' });
});

test('someone can say they will miss a meeting', async ({ page }) => {
  await page.goto('/meetings');
  await page.getByLabel('Reason').fill('Family event');

  const sent = page.waitForRequest((request) => request.url().endsWith('/absences'));
  await page.getByRole('button', { name: 'Let the team know' }).click();
  expect((await sent).postDataJSON()).toMatchObject({ reason: 'Family event' });
});

test('you cannot extend the deadline on your own task', async ({ page }) => {
  await page.goto('/tasks?task=t1');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('A teammate has to extend the deadline')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Extend deadline' })).toHaveCount(0);
});

test('extending a teammate’s task deadline asks why', async ({ page }) => {
  // The same task, given to someone other than the signed-in Founder.
  await page.route('**/api/v1/tasks/t1', (route) =>
    route.fulfill(
      ok({
        task: {
          ...tasks[0],
          assignees: [teammate],
          checklistItems: [],
          extensions: [],
          comments: [],
          activity: [],
          attachments: [],
        },
      }),
    ),
  );
  await page.goto('/tasks?task=t1');
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Extend deadline' }).click();
  await dialog.getByLabel('New deadline').fill('2030-01-20');
  await expect(dialog.getByRole('button', { name: 'Extend', exact: true })).toBeDisabled();
  await dialog.getByLabel('Why is it being extended?').fill('Waiting on photos');
  expect(await overflow(page)).toBeLessThanOrEqual(0);

  const sent = page.waitForRequest((request) => request.url().endsWith('/tasks/t1/extend'));
  await dialog.getByRole('button', { name: 'Extend', exact: true }).click();
  expect((await sent).postDataJSON()).toEqual({
    dueDate: '2030-01-20',
    note: 'Waiting on photos',
  });
});

test('a project shows why its deadline moved', async ({ page }) => {
  await page.goto('/projects/p1');
  await expect(page.getByRole('list', { name: 'Deadline changes' })).toContainText(
    'The client added a booking page',
  );
  await expect(page.getByRole('button', { name: 'Extend deadline' })).toBeVisible();
  expect(await overflow(page)).toBeLessThanOrEqual(0);
});

test('the board scrolls inside the page and cards can be dragged', async ({ page, isMobile }) => {
  await page.goto('/projects/p1');
  await page.getByRole('button', { name: 'Board' }).click();
  await expect(page.getByRole('region', { name: 'In progress' })).toBeVisible();
  expect(await overflow(page)).toBeLessThanOrEqual(0);

  // Touch screens use each card's status menu instead.
  test.skip(isMobile, 'Dragging is a mouse gesture');
  const moved = page.waitForRequest((request) => request.method() === 'PATCH');
  await page
    .locator('article', { hasText: tasks[0].title })
    .dragTo(page.getByRole('region', { name: 'Pending' }));

  const request = await moved;
  expect(request.url()).toContain('/tasks/t1');
  expect(request.postDataJSON()).toEqual({ status: 'PENDING' });
});
