import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  buildIntegration,
  createAdmin,
  meta,
  RUN_DB,
  tokenFromMail,
  truncateAll,
} from './helpers.js';

const ORIGIN = 'http://localhost:5173';
const creds = { email: 'founder@team.test', password: 'bootstrap-pass-9', fullName: 'Founder' };

describe.skipIf(!RUN_DB)('authentication (integration)', () => {
  let h;
  let admin;

  beforeAll(async () => {
    h = buildIntegration();
    admin = await createAdmin();
  });
  afterAll(async () => {
    await h?.db.disconnect();
    await admin?.end();
  });
  beforeEach(async () => {
    h.mails.length = 0;
    await truncateAll(admin);
  });

  const bootstrap = async () => {
    await h.service.register(creds, meta);
    return h.service.login({ email: creds.email, password: creds.password }, meta);
  };

  describe('registration (HTTP)', () => {
    it('creates the first account and emails a verification link', async () => {
      const res = await request(h.app)
        .post('/api/v1/auth/register')
        .set('Origin', ORIGIN)
        .send(creds);

      expect(res.status).toBe(202);
      expect(h.mails).toHaveLength(1);
      expect(h.mails[0].to).toBe(creds.email);
      expect(tokenFromMail(h.mails[0])).toBeTruthy();
    });

    it('refuses registration once the team exists', async () => {
      await request(h.app).post('/api/v1/auth/register').set('Origin', ORIGIN).send(creds);
      const res = await request(h.app)
        .post('/api/v1/auth/register')
        .set('Origin', ORIGIN)
        .send({ ...creds, email: 'second@team.test' });

      expect(res.status).toBe(403);
      expect(res.body.code).toBe('REGISTRATION_CLOSED');
    });

    it('requires the application origin', async () => {
      const res = await request(h.app)
        .post('/api/v1/auth/register')
        .set('Origin', 'https://evil.test')
        .send(creds);

      expect(res.status).toBe(403);
      expect(res.body.code).toBe('ORIGIN_NOT_ALLOWED');
    });

    it('reports setup state before and after the first account', async () => {
      const before = await request(h.app).get('/api/v1/auth/status');
      expect(before.body.data).toEqual({ setupRequired: true });

      await h.service.register(creds, meta);
      const after = await request(h.app).get('/api/v1/auth/status');
      expect(after.body.data).toEqual({ setupRequired: false });
    });
  });

  describe('login and profile (HTTP)', () => {
    beforeEach(async () => {
      await h.service.register(creds, meta);
    });

    it('rejects the wrong password', async () => {
      const res = await request(h.app)
        .post('/api/v1/auth/login')
        .set('Origin', ORIGIN)
        .send({ email: creds.email, password: 'wrong-password-1' });

      expect(res.status).toBe(401);
      expect(res.body.code).toBe('INVALID_CREDENTIALS');
    });

    it('signs in and returns an access token the profile route accepts', async () => {
      const login = await request(h.app)
        .post('/api/v1/auth/login')
        .set('Origin', ORIGIN)
        .send({ email: creds.email, password: creds.password });

      expect(login.status).toBe(200);
      expect(login.body.data.accessToken).toBeTruthy();
      expect(login.headers['set-cookie'].join()).toContain('wf_refresh');

      const me = await request(h.app)
        .get('/api/v1/users/me')
        .set('Authorization', `Bearer ${login.body.data.accessToken}`);

      expect(me.status).toBe(200);
      expect(me.body.data.user.email).toBe(creds.email);
    });

    it('refuses the profile route without a token', async () => {
      const res = await request(h.app).get('/api/v1/users/me');
      expect(res.status).toBe(401);
    });
  });

  describe('refresh rotation (service)', () => {
    const refresh = (grant) =>
      h.service.refresh({ refreshToken: grant.refreshToken, csrfToken: grant.csrfToken }, meta);

    it('issues a new refresh token on every rotation', async () => {
      const grant = await bootstrap();
      const rotated = await refresh(grant);
      expect(rotated.refreshToken).not.toBe(grant.refreshToken);
      expect(rotated.user.id).toBe(grant.user.id);
    });

    it('ends the whole session when a genuinely spent token is reused', async () => {
      const grant = await bootstrap();
      const first = await refresh(grant); // grant spent, replacement unused
      const second = await refresh(first); // grant's replacement is now also spent

      // Reusing the original is no longer a double-tab race: its replacement is used,
      // so it is treated as theft and the session is revoked.
      await expect(refresh(grant)).rejects.toMatchObject({ code: 'SESSION_INVALID' });
      // The latest valid token is revoked along with the session.
      await expect(refresh(second)).rejects.toMatchObject({ code: 'SESSION_INVALID' });
    });

    it('tolerates a double-tab race within the grace window', async () => {
      const grant = await bootstrap();
      const rotated = await refresh(grant);
      // Reusing the just-rotated token (replacement still unused) is a race, not theft.
      await expect(refresh(grant)).rejects.toMatchObject({ code: 'REFRESH_RACE' });
      // The session survives: the new token still works.
      const again = await refresh(rotated);
      expect(again.refreshToken).toBeTruthy();
    });

    it('rejects a refresh with an invalid CSRF token', async () => {
      const grant = await bootstrap();
      await expect(
        h.service.refresh({ refreshToken: grant.refreshToken, csrfToken: 'bad.token' }, meta),
      ).rejects.toMatchObject({ code: 'CSRF_INVALID' });
    });
  });

  describe('logout (service)', () => {
    it('revokes the session so its refresh token stops working', async () => {
      const grant = await bootstrap();
      await h.service.logout(
        { refreshToken: grant.refreshToken, csrfToken: grant.csrfToken },
        meta,
      );
      await expect(
        h.service.refresh({ refreshToken: grant.refreshToken, csrfToken: grant.csrfToken }, meta),
      ).rejects.toMatchObject({ code: 'SESSION_INVALID' });
    });
  });

  describe('email verification (service)', () => {
    it('marks the address verified from the emailed token', async () => {
      await h.service.register(creds, meta);
      const token = tokenFromMail(h.mails[0]);
      const grant = await h.service.login({ email: creds.email, password: creds.password }, meta);
      expect(grant.user.emailVerified).toBe(false);

      await h.service.verifyEmail({ token }, meta);
      const user = await h.service.currentUser(grant.user.id);
      expect(user.emailVerified).toBe(true);
    });

    it('rejects an unknown token', async () => {
      await expect(h.service.verifyEmail({ token: 'x'.repeat(30) }, meta)).rejects.toMatchObject({
        code: 'INVALID_TOKEN',
      });
    });
  });

  describe('password reset (service)', () => {
    it('resets the password, signs other sessions out and lets the new one in', async () => {
      const grant = await bootstrap();
      h.mails.length = 0;
      await h.service.forgotPassword({ email: creds.email });
      const token = tokenFromMail(h.mails.find((m) => tokenFromMail(m)));
      const newPassword = 'brand-new-pass-2';

      await h.service.resetPassword({ token, password: newPassword }, meta);

      await expect(
        h.service.refresh({ refreshToken: grant.refreshToken, csrfToken: grant.csrfToken }, meta),
      ).rejects.toMatchObject({ code: 'SESSION_INVALID' });
      await expect(
        h.service.login({ email: creds.email, password: creds.password }, meta),
      ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });

      const relogin = await h.service.login({ email: creds.email, password: newPassword }, meta);
      expect(relogin.user.email).toBe(creds.email);
    });

    it('stays silent for an unknown address', async () => {
      await h.service.forgotPassword({ email: 'nobody@team.test' });
      expect(h.mails).toHaveLength(0);
    });
  });

  describe('change password (service)', () => {
    it('keeps the current session and revokes the others', async () => {
      const grant = await bootstrap();
      const current = await h.service.identifyAccess(grant.accessToken);
      const other = await h.service.login({ email: creds.email, password: creds.password }, meta);

      await h.account.changePassword(
        current,
        { currentPassword: creds.password, newPassword: 'changed-pass-77' },
        meta,
      );

      expect(await h.service.identifyAccess(grant.accessToken)).toMatchObject({
        userId: grant.user.id,
      });
      await expect(
        h.service.refresh({ refreshToken: other.refreshToken, csrfToken: other.csrfToken }, meta),
      ).rejects.toMatchObject({ code: 'SESSION_INVALID' });
    });

    it('rejects a wrong current password', async () => {
      const grant = await bootstrap();
      const current = await h.service.identifyAccess(grant.accessToken);
      await expect(
        h.account.changePassword(
          current,
          { currentPassword: 'nope', newPassword: 'changed-pass-77' },
          meta,
        ),
      ).rejects.toMatchObject({ code: 'INVALID_PASSWORD' });
    });
  });
});
