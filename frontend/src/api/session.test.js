import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSession } from './session';

const user = {
  id: 'u1',
  email: 'a@example.test',
  fullName: 'A',
  emailVerified: true,
  timezone: 'UTC',
  theme: 'system',
};

const ok = (data) =>
  new Response(JSON.stringify({ success: true, message: 'ok', data }), { status: 200 });
const fail = (status, code) =>
  new Response(JSON.stringify({ success: false, message: code, code }), { status });
const grant = (accessToken) => ok({ user, accessToken });

/** `routes` maps a path to the responses it gives, in order. */
function serve(routes) {
  const fetch = vi.fn(async (path) => {
    const next = routes[path]?.shift();
    if (!next) throw new TypeError('Failed to fetch');
    return next;
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

const REFRESH = '/api/v1/auth/refresh';
const signedInCookie = () => {
  vi.spyOn(document, 'cookie', 'get').mockReturnValue('theme=x; __Secure-wf_csrf=abc.def');
};

afterEach(() => vi.restoreAllMocks());

describe('session', () => {
  it('starts signed out without a cookie and makes no request', async () => {
    const fetch = serve({});
    const session = createSession();

    expect(session.getState().status).toBe('signedOut');
    await expect(session.restore()).resolves.toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('restores from the cookie, sending the CSRF header', async () => {
    signedInCookie();
    const fetch = serve({ [REFRESH]: [grant('t1')] });
    const session = createSession();
    await session.restore();

    expect(session.getState()).toEqual({ status: 'signedIn', user });
    expect(fetch.mock.calls[0][1].headers['X-CSRF-Token']).toBe('abc.def');
  });

  it('refreshes once when called in parallel', async () => {
    signedInCookie();
    const fetch = serve({ [REFRESH]: [grant('t1')] });
    const session = createSession();
    await Promise.all([session.refresh(), session.refresh()]);

    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('retries after losing a race with another tab', async () => {
    signedInCookie();
    serve({ [REFRESH]: [fail(409, 'REFRESH_RACE'), grant('t1')] });
    const session = createSession();

    await expect(session.refresh()).resolves.toBe(true);
  });

  it('renews an expired token and repeats the request', async () => {
    signedInCookie();
    const fetch = serve({
      [REFRESH]: [grant('t1'), grant('t2')],
      '/x': [fail(401, 'UNAUTHORIZED'), ok({ n: 1 })],
    });
    const session = createSession();
    await session.restore();

    await expect(session.request('/x')).resolves.toEqual({ n: 1 });
    expect(fetch.mock.calls.at(-1)[1].headers.Authorization).toBe('Bearer t2');
  });

  it('signs out when the session has ended', async () => {
    signedInCookie();
    serve({
      [REFRESH]: [grant('t1'), fail(401, 'SESSION_INVALID')],
      '/x': [fail(401, 'UNAUTHORIZED')],
    });
    const session = createSession();
    await session.restore();

    await expect(session.request('/x')).rejects.toMatchObject({ status: 401 });
    expect(session.getState().status).toBe('signedOut');
  });

  it('does not sign out when the server is unreachable', async () => {
    signedInCookie();
    serve({});
    const session = createSession();
    await session.restore();

    expect(session.getState().status).toBe('error');
  });

  it('stays signed out when a refresh finishes during sign-out', async () => {
    signedInCookie();
    let finishRefresh;
    const calls = [];
    vi.stubGlobal(
      'fetch',
      vi.fn((path) => {
        calls.push(path);
        if (path !== REFRESH) return Promise.resolve(ok({}));
        return new Promise((resolve) => (finishRefresh = () => resolve(grant('late'))));
      }),
    );
    const session = createSession();
    const refreshing = session.refresh();
    const leaving = session.logout();
    await vi.waitFor(() => expect(finishRefresh).toBeDefined());
    finishRefresh();
    await Promise.all([refreshing, leaving]);

    expect(calls).toEqual([REFRESH, '/api/v1/auth/logout']);
    expect(session.getState().status).toBe('signedOut');
  });

  it('keeps no token in browser storage', async () => {
    signedInCookie();
    serve({ [REFRESH]: [grant('very-secret-token')] });
    await createSession().restore();

    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain('very-secret');
  });
});
