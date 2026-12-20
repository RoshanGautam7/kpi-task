import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { Providers } from '@/app/Providers';
import { formatDueDate, isOverdue } from '@/features/board/dates';
import { SampleProjectPage } from './SampleProjectPage';

function renderPage() {
  const user = userEvent.setup();
  render(
    <Providers>
      <MemoryRouter>
        <SampleProjectPage />
      </MemoryRouter>
    </Providers>,
  );
  return user;
}

const column = (name) => screen.getByRole('region', { name });
const card = (title) => screen.getByRole('button', { name: title }).closest('article');

describe('sample project board', () => {
  it('shows the project, its views and a column per status', () => {
    renderPage();

    expect(screen.getByRole('heading', { level: 1, name: 'Website relaunch' })).toBeInTheDocument();
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Overview',
      'List',
      'Board',
      'Dashboard',
      'Workload',
      'Calendar',
      'Workflow',
    ]);
    for (const name of ['Backlog', 'To Do', 'In Progress', 'In Review', 'Blocked', 'Completed']) {
      expect(column(name)).toBeInTheDocument();
    }
  });

  it('describes progress and overdue work in text', () => {
    renderPage();
    const overdue = card('Build responsive navigation');

    expect(within(overdue).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '3');
    expect(overdue).toHaveTextContent('Overdue, due 27 Nov');
    expect(card('Agree site map')).not.toHaveTextContent('Overdue');
  });

  it('groups by priority', async () => {
    const user = renderPage();
    await user.click(screen.getByRole('button', { name: /^Group/ }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'Priority' }));

    expect(within(column('Urgent')).getAllByRole('article')).toHaveLength(1);
    expect(screen.queryByRole('region', { name: 'Backlog' })).not.toBeInTheDocument();
  });

  it('hides card fields', async () => {
    const user = renderPage();
    await user.click(screen.getByRole('button', { name: /^Hide/ }));
    await user.click(await screen.findByRole('menuitemcheckbox', { name: 'Progress' }));

    expect(screen.queryAllByRole('progressbar', { hidden: true })).toHaveLength(0);
  });

  it('filters by priority', async () => {
    const user = renderPage();
    await user.click(screen.getByRole('button', { name: /^Filter/ }));
    await user.click(await screen.findByRole('menuitemcheckbox', { name: 'Urgent' }));

    expect(screen.getAllByRole('article', { hidden: true })).toHaveLength(1);
  });

  it('opens task details and copies the share link', async () => {
    const user = renderPage();
    await user.click(screen.getByRole('button', { name: 'Connect analytics' }));
    expect(screen.getByRole('dialog', { name: 'Task details' })).toHaveTextContent(
      'Status: Blocked',
    );
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: 'Share' }));
    await user.click(screen.getByRole('button', { name: 'Copy link' }));
    expect(await navigator.clipboard.readText()).toBe(window.location.href);
  });

  it('collapses the sidebar and remembers it', async () => {
    const user = renderPage();
    await user.click(screen.getByRole('button', { name: 'Collapse sidebar' }));

    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toBeInTheDocument();
    expect(localStorage.getItem('sidebar-collapsed')).toBe('true');
  });
});

describe('calendar dates', () => {
  it('formats without a timezone shift and judges overdue by date', () => {
    expect(formatDueDate('2026-12-01')).toBe('1 Dec');
    expect(isOverdue({ dueDate: '2026-11-29', status: 'todo' }, '2026-11-29')).toBe(false);
    expect(isOverdue({ dueDate: '2026-11-28', status: 'todo' }, '2026-11-29')).toBe(true);
  });
});
