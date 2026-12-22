// Typed wrappers over the auth and account endpoints. Pages and the auth context
// call these; none of them know about tokens or cookies — session.js owns that.
import { authFetch, refreshSession, setAccessToken } from './session';

export { refreshSession, setAccessToken };

const query = (params) => {
  if (!params) return '';
  const search = new URLSearchParams(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== ''),
  ).toString();
  return search ? `?${search}` : '';
};

// --- Session lifecycle -----------------------------------------------------

export const getCsrf = () => authFetch('/auth/csrf', { auth: false });

/** Resume a session on page load: mint a CSRF token, then rotate the refresh token. */
export async function resumeSession() {
  await getCsrf();
  return refreshSession();
}

export async function login(body) {
  const grant = await authFetch('/auth/login', { method: 'POST', body, auth: false });
  setAccessToken(grant.accessToken);
  return grant;
}

export async function acceptInvitation(body) {
  const grant = await authFetch('/auth/invitations/accept', { method: 'POST', body, auth: false });
  setAccessToken(grant.accessToken);
  return grant;
}

export async function logout() {
  try {
    await authFetch('/auth/logout', { method: 'POST', body: {}, auth: false, csrf: true });
  } finally {
    setAccessToken(null);
  }
}

export async function logoutAll() {
  try {
    await authFetch('/auth/logout-all', { method: 'POST', body: {}, auth: true });
  } finally {
    setAccessToken(null);
  }
}

export const getMe = () => authFetch('/users/me', { auth: true });

// --- Email and password flows ---------------------------------------------

export const forgotPassword = (body) =>
  authFetch('/auth/forgot-password', { method: 'POST', body, auth: false });
export const resetPassword = (body) =>
  authFetch('/auth/reset-password', { method: 'POST', body, auth: false });
export const verifyEmail = (body) =>
  authFetch('/auth/verify-email', { method: 'POST', body, auth: false });
export const resendVerification = (body) =>
  authFetch('/auth/resend-verification', { method: 'POST', body, auth: false });

// --- Account management (authenticated) ------------------------------------

export const changePassword = (body) =>
  authFetch('/users/me/password', { method: 'PATCH', body, auth: true });
export const listSessions = (params) =>
  authFetch(`/users/me/sessions${query(params)}`, { auth: true });
export const revokeSession = (id) =>
  authFetch(`/users/me/sessions/${id}`, { method: 'DELETE', auth: true });
export const loginHistory = (params) =>
  authFetch(`/users/me/login-history${query(params)}`, { auth: true });

// --- Invitations ------------------------------------------------------------

export const createInvitation = (body) =>
  authFetch('/auth/invitations', { method: 'POST', body, auth: true });
export const listInvitations = (params) =>
  authFetch(`/auth/invitations${query(params)}`, { auth: true });
export const revokeInvitation = (id) =>
  authFetch(`/auth/invitations/${id}`, { method: 'DELETE', auth: true });
export const lookupInvitation = (body) =>
  authFetch('/auth/invitations/lookup', { method: 'POST', body, auth: false });

// --- Team members -----------------------------------------------------------

export const listMembers = () => authFetch('/team/members', { auth: true });
export const removeMember = (id) =>
  authFetch(`/team/members/${id}`, { method: 'DELETE', auth: true });
