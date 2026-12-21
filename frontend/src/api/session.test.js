import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authFetch, setAccessToken } from './session';

const envelope = (data, { status = 200, success = true, code } = {}) =>
  new Response(
    JSON.stringify(success ? { success, message: 'ok', data } : { success, message: 'no', code }),
    {
      status,
      headers: { 'Content-Type': 'application/json' },
    },
  );

const lastInit = (mock, index = mock.mock.calls.length - 1) => mock.mock.calls[index][1];
const header = (init, name) => new Headers(init.headers).get(name);

describe('authFetch', () => {
  beforeEach(() => setAccessToken(null));

  it('prefixes the API base and attaches the bearer token', async () => {
    setAccessToken('tok-1');
    const fetchMock = vi.fn().mockResolvedValue(envelope({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);

    await authFetch('/users/me');

    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/users/me');
    expect(header(lastInit(fetchMock), 'Authorization')).toBe('Bearer tok-1');
  });

  it('refreshes once on 401 and retries with the rotated token', async () => {
    setAccessToken('stale');
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(envelope(null, { status: 401, success: false, code: 'UNAUTHORIZED' }))
      .mockResolvedValueOnce(envelope({ accessToken: 'fresh' })) // POST /auth/refresh
      .mockResolvedValueOnce(envelope({ ok: true })); // retried request
    vi.stubGlobal('fetch', fetchMock);

    const result = await authFetch('/users/me');

    expect(result).toEqual({ ok: true });
    expect(fetchMock.mock.calls[1][0]).toBe('/api/v1/auth/refresh');
    expect(header(lastInit(fetchMock), 'Authorization')).toBe('Bearer fresh');
  });

  it('does not retry when the caller opts out of auth', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(envelope(null, { status: 401, success: false, code: 'UNAUTHORIZED' }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      authFetch('/auth/login', { method: 'POST', body: {}, auth: false }),
    ).rejects.toMatchObject({
      status: 401,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('repeats the CSRF cookie as a header on cookie routes', async () => {
    // jsdom will not store a __Secure- cookie over http, so stub the reader.
    vi.spyOn(document, 'cookie', 'get').mockReturnValue('__Secure-wf_csrf=csrf-xyz; other=1');
    const fetchMock = vi.fn().mockResolvedValue(envelope({}));
    vi.stubGlobal('fetch', fetchMock);

    await authFetch('/auth/logout', { method: 'POST', body: {}, auth: false, csrf: true });

    expect(header(lastInit(fetchMock), 'X-CSRF-Token')).toBe('csrf-xyz');
  });
});
