import { z } from 'zod';
import { apiRequest } from '@/api/client';
import { jsonBody, session } from '@/api/session';

const post = (path, body) => apiRequest(`/api/v1/auth/${path}`, jsonBody('POST', body));

export const register = (body) => post('register', body);
export const forgotPassword = (body) => post('forgot-password', body);
export const resendVerification = (body) => post('resend-verification', body);
export const verifyEmail = (body) => post('verify-email', body);
export const resetPassword = (body) => post('reset-password', body);

const device = { userAgent: z.string().nullable(), ipAddress: z.string().nullable() };
const paged = (item) =>
  z.object({
    items: z.array(item),
    meta: z.object({ page: z.number(), pageSize: z.number(), total: z.number() }),
  });

const sessions = paged(
  z.object({ id: z.string(), current: z.boolean(), lastUsedAt: z.string(), ...device }),
);
const logins = paged(
  z.object({ id: z.string(), outcome: z.string(), createdAt: z.string(), ...device }),
);

export const getSessions = (page, { signal }) =>
  session.request(`/api/v1/users/me/sessions?page=${page}&pageSize=10`, {
    signal,
    schema: sessions,
  });
export const getLoginHistory = (page, { signal }) =>
  session.request(`/api/v1/users/me/login-history?page=${page}&pageSize=10`, {
    signal,
    schema: logins,
  });
export const revokeSession = (id) =>
  session.request(`/api/v1/users/me/sessions/${id}`, jsonBody('DELETE', {}));
export const changePassword = (body) =>
  session.request('/api/v1/users/me/password', jsonBody('PATCH', body));
