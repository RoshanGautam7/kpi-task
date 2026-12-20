import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { createQueryClient, Providers } from '@/app/Providers';
import { StatusPage } from './StatusPage';

const reply = (body, status = 200) => new Response(JSON.stringify(body), { status });
const live = () => reply({ success: true, message: 'ok', data: { status: 'ok', app: 'Test App' } });
const ready = () =>
  reply({ success: true, message: 'ok', data: { status: 'ready', checks: { database: 'up' } } });
const notReady = () =>
  reply({ success: false, message: 'Not ready', code: 'NOT_READY', errors: [] }, 503);

function renderPage(handlers) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path) => handlers[path]()),
  );
  render(
    <Providers queryClient={createQueryClient({ retry: false })}>
      <StatusPage />
    </Providers>,
  );
}

describe('StatusPage', () => {
  it('shows both services as healthy', async () => {
    renderPage({ '/healthz': live, '/readyz': ready });

    expect(await screen.findByText('Connected')).toBeInTheDocument();
    expect(screen.getByText('Running')).toBeInTheDocument();
    expect(screen.getByText('Test App is responding')).toBeInTheDocument();
  });

  it('shows the database as unavailable', async () => {
    renderPage({ '/healthz': live, '/readyz': notReady });

    expect(await screen.findByText('Unavailable')).toBeInTheDocument();
    expect(screen.getByText('Running')).toBeInTheDocument();
  });

  it('shows an error state and recovers on retry', async () => {
    let up = false;
    renderPage({
      '/healthz': () => (up ? live() : new Response('', { status: 502 })),
      '/readyz': () => (up ? ready() : new Response('', { status: 502 })),
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('The API is unreachable');

    up = true;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Connected')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
