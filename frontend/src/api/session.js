// The signed-in session. The access token lives only in this module's memory; the
// refresh token is an HttpOnly cookie that scripts never see.
import { z } from 'zod';
import { ApiError, apiRequest } from './client';

const CSRF_COOKIE = '__Secure-wf_csrf';
const RACE_RETRY_MS = 300;

export const userSchema = z.object({
  id: z.string(),
  email: z.string(),
  fullName: z.string(),
  emailVerified: z.boolean(),
  timezone: z.string(),
  theme: z.string(),
});
const grantSchema = z.object({ user: userSchema, accessToken: z.string() });

const readCsrf = () =>
  document.cookie
    .split('; ')
    .find((part) => part.startsWith(`${CSRF_COOKIE}=`))
    ?.slice(CSRF_COOKIE.length + 1);

export const jsonBody = (method, body) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

export function createSession() {
  let accessToken = null;
  let refreshing = null;
  // Counts sign-ins and sign-outs, so a late refresh cannot undo either.
  let changes = 0;
  // With no cookie there is nothing to restore, so no request is needed.
  let state = { status: readCsrf() ? 'loading' : 'signedOut', user: null };
  const listeners = new Set();

  function set(next) {
    state = next;
    listeners.forEach((listener) => listener());
  }

  function start({ user, accessToken: token }) {
    changes += 1;
    accessToken = token;
    set({ status: 'signedIn', user });
  }

  function end() {
    changes += 1;
    accessToken = null;
    set({ status: 'signedOut', user: null });
  }

  /** A POST authenticated by the refresh cookie, so it must carry the CSRF token. */
  const cookiePost = (path, schema) =>
    apiRequest(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': readCsrf() ?? '' },
      body: '{}',
      schema,
    });

  async function rotate() {
    try {
      return await cookiePost('/api/v1/auth/refresh', grantSchema);
    } catch (error) {
      if (error.code !== 'REFRESH_RACE') throw error;
      // Another tab rotated first; its new cookie is already in place.
      await new Promise((resolve) => setTimeout(resolve, RACE_RETRY_MS));
      return cookiePost('/api/v1/auth/refresh', grantSchema);
    }
  }

  // One refresh at a time, in this tab and across tabs.
  const exclusively = (work) =>
    navigator.locks ? navigator.locks.request('wf-refresh', work) : work();

  /** Resolves true when signed in, false when the session has ended. */
  function refresh() {
    refreshing ??= exclusively(async () => {
      if (!readCsrf()) {
        end();
        return false;
      }
      const before = changes;
      const superseded = () => changes !== before;
      try {
        const granted = await rotate();
        if (superseded()) return state.status === 'signedIn';
        start(granted);
        return true;
      } catch (error) {
        if (superseded()) return state.status === 'signedIn';
        if (error.code === 'SESSION_INVALID' || error.code === 'CSRF_INVALID') {
          end();
          return false;
        }
        // The server was unreachable: the session may still be fine.
        if (state.status === 'loading') set({ status: 'error', user: null });
        throw error;
      }
    }).finally(() => {
      refreshing = null;
    });
    return refreshing;
  }

  const withToken = (path, { headers, ...options }) =>
    apiRequest(path, {
      ...options,
      headers: { ...headers, Authorization: `Bearer ${accessToken}` },
    });

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    refresh,
    restore() {
      if (state.status === 'error') set({ status: 'loading', user: null });
      // The failure is already recorded in the state.
      return refresh().catch(() => false);
    },
    async login(credentials) {
      start(
        await apiRequest('/api/v1/auth/login', {
          ...jsonBody('POST', credentials),
          schema: grantSchema,
        }),
      );
    },
    logout() {
      // Waits for any refresh, in this tab or another, to finish writing its cookies.
      return exclusively(async () => {
        await cookiePost('/api/v1/auth/logout');
        end();
      });
    },
    async logoutAll() {
      await this.request('/api/v1/auth/logout-all', jsonBody('POST', {}));
      end();
    },
    /** Forgets the local session after the server has ended it. */
    end,
    /** An authenticated call that renews an expired access token once. */
    async request(path, options = {}) {
      const used = accessToken;
      try {
        return await withToken(path, options);
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 401) throw error;
        // Skip the refresh if another request already replaced the token.
        if (accessToken === used && !(await refresh())) throw error;
        return withToken(path, options);
      }
    },
  };
}

export const session = createSession();
