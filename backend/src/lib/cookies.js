export const REFRESH_COOKIE = '__Secure-wf_refresh';
export const CSRF_COOKIE = '__Secure-wf_csrf';

// Browsers treat localhost as secure, so `Secure` stays on in development too.
const base = { secure: true, sameSite: 'strict' };
const refreshOptions = { ...base, httpOnly: true, path: '/api/v1/auth' };
// Readable by the application so it can copy the value into the CSRF header.
const csrfOptions = { ...base, httpOnly: false, path: '/' };

export function readCookie(req, name) {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const at = part.indexOf('=');
    if (at > 0 && part.slice(0, at).trim() === name) {
      try {
        return decodeURIComponent(part.slice(at + 1).trim());
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

export function setSessionCookies(res, { refreshToken, csrfToken, expiresAt }) {
  const expires = expiresAt;
  res.cookie(REFRESH_COOKIE, refreshToken, { ...refreshOptions, expires });
  setCsrfCookie(res, { csrfToken, expiresAt });
}

export function setCsrfCookie(res, { csrfToken, expiresAt }) {
  res.cookie(CSRF_COOKIE, csrfToken, { ...csrfOptions, expires: expiresAt });
}

export function clearSessionCookies(res) {
  res.clearCookie(REFRESH_COOKIE, refreshOptions);
  res.clearCookie(CSRF_COOKIE, csrfOptions);
}
