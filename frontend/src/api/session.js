// Session plumbing: the access token lives only in memory; the rotating refresh
// token and the CSRF token live in cookies the server sets. Requests attach the
// access token as a bearer, repeat the CSRF cookie on cookie-authenticated routes,
// and transparently refresh once when the access token has expired.
import { ApiError, apiRequest } from './client';

const BASE = import.meta.env.VITE_API_URL || '/api/v1';
const CSRF_COOKIE = '__Secure-wf_csrf';

let accessToken = null;
export const setAccessToken = (value) => {
  accessToken = value;
};
export const getAccessToken = () => accessToken;

function csrfHeader() {
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${CSRF_COOKIE}=([^;]+)`));
  return match ? { 'X-CSRF-Token': decodeURIComponent(match[1]) } : {};
}

// Dedupe concurrent refreshes so a burst of 401s triggers only one rotation.
let pendingRefresh = null;
export function refreshSession() {
  pendingRefresh ??= (async () => {
    try {
      const grant = await apiRequest(`${BASE}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...csrfHeader() },
        body: '{}',
      });
      accessToken = grant.accessToken;
      return grant;
    } finally {
      pendingRefresh = null;
    }
  })();
  return pendingRefresh;
}

export async function authFetch(
  path,
  { method = 'GET', body, auth = true, csrf = false, schema, _retry = true } = {},
) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth && accessToken) headers.Authorization = `Bearer ${accessToken}`;
  if (csrf) Object.assign(headers, csrfHeader());

  try {
    return await apiRequest(`${BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      schema,
    });
  } catch (error) {
    // An expired access token is recoverable: refresh once, then retry.
    if (_retry && auth && error instanceof ApiError && error.status === 401) {
      await refreshSession();
      return authFetch(path, { method, body, auth, csrf, schema, _retry: false });
    }
    throw error;
  }
}
