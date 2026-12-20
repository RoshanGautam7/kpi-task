import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { describe, expect, it, vi } from 'vitest';
import { Providers } from '@/app/Providers';
import { deviceName } from '../deviceName';
import { RequireAuth } from '../components/RequireAuth';
import { LoginPage } from './LoginPage';
import { RegisterPage } from './RegisterPage';
import { ResetPasswordPage } from './ResetPasswordPage';

function open(path) {
  const router = createMemoryRouter(
    [
      { path: '/login', element: <LoginPage /> },
      { path: '/register', element: <RegisterPage /> },
      { path: '/reset-password', element: <ResetPasswordPage /> },
      { element: <RequireAuth />, children: [{ path: '/private', element: <p>Secret</p> }] },
    ],
    { initialEntries: [path] },
  );
  render(
    <Providers>
      <RouterProvider router={router} />
    </Providers>,
  );
  return router;
}

const reply = (body, status) =>
  vi.fn().mockImplementation(async () => new Response(JSON.stringify(body), { status }));

describe('deviceName', () => {
  it.each([
    ['Mozilla/5.0 (Windows NT 10.0) Chrome/150.0 Safari/537.36 Edg/150.0', 'Edge on Windows'],
    ['Mozilla/5.0 (Linux; Android 14) Chrome/150.0 Mobile Safari/537.36', 'Chrome on Android'],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) Safari/604.1', 'Safari on iOS'],
    [null, 'Unknown device'],
  ])('describes %s', (userAgent, name) => expect(deviceName(userAgent)).toBe(name));
});

describe('sign-in screens', () => {
  it('sends visitors from a private page to sign in', async () => {
    open('/private');

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeVisible();
    expect(screen.queryByText('Secret')).not.toBeInTheDocument();
  });

  it('validates before sending', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    open('/register');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('Use at least 10 characters')).toBeVisible();
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('shows the API message when sign-in fails', async () => {
    vi.stubGlobal(
      'fetch',
      reply(
        {
          success: false,
          message: 'Email or password is incorrect',
          code: 'INVALID_CREDENTIALS',
        },
        401,
      ),
    );
    open('/login');
    await userEvent.type(screen.getByLabelText('Email'), 'a@example.test');
    await userEvent.type(screen.getByLabelText('Password'), 'wrong password');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Email or password is incorrect');
  });

  it('sends the reset token in the body and removes it from the address', async () => {
    const fetch = reply({ success: true, message: 'ok', data: {} }, 200);
    vi.stubGlobal('fetch', fetch);
    const router = open('/reset-password#token=abcdefghij0123456789');
    await userEvent.type(screen.getByLabelText('New password'), 'a long new passphrase');
    expect(router.state.location.hash).toBe('');
    await userEvent.click(screen.getByRole('button', { name: 'Change password' }));

    expect(await screen.findByRole('heading', { name: 'Password changed' })).toBeVisible();
    expect(JSON.parse(fetch.mock.calls[0][1].body).token).toBe('abcdefghij0123456789');
  });
});
