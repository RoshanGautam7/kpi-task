import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  buildIntegration,
  createAdmin,
  founder as creds,
  meta,
  RUN_DB,
  truncateAll,
} from './helpers.js';

const ORIGIN = 'http://localhost:5173';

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
    await truncateAll(admin);
  });

  const addFounder = () => h.team.addMember(null, creds, meta);
  const bootstrap = async () => {
    await addFounder();
    return h.signIn(creds);
  };
  const post = (body) => request(h.app).post('/api/v1/auth/login').set('Origin', ORIGIN).send(body);

  describe('login and profile (HTTP)', () => {
    beforeEach(addFounder);

    it.each([
      ['email', creds.email],
      ['username', creds.username],
      ['username in any case', 'FOUNDER'],
    ])('signs in by %s', async (_label, identifier) => {
      const login = await post({ identifier, password: creds.password });

      expect(login.status).toBe(200);
      expect(login.headers['set-cookie'].join()).toContain('wf_refresh');

      const me = await request(h.app)
        .get('/api/v1/users/me')
        .set('Authorization', `Bearer ${login.body.data.accessToken}`);

      expect(me.status).toBe(200);
      expect(me.body.data.user).toMatchObject({ email: creds.email, username: 'founder' });
      expect(me.body.data.user).not.toHaveProperty('passwordHash');
    });

    it('requires the application origin', async () => {
      const res = await request(h.app)
        .post('/api/v1/auth/login')
        .set('Origin', 'https://evil.test')
        .send({ identifier: creds.username, password: creds.password });

      expect(res.status).toBe(403);
      expect(res.body.code).toBe('ORIGIN_NOT_ALLOWED');
    });

    it('refuses the profile route without a token', async () => {
      const res = await request(h.app).get('/api/v1/users/me');
      expect(res.status).toBe(401);
    });

    it('has no public way to create an account', async () => {
      const res = await request(h.app)
        .post('/api/v1/auth/register')
        .set('Origin', ORIGIN)
        .send(creds);
      expect(res.status).toBe(404);
    });
  });

  describe('lockout', () => {
    const wrong = () => h.signIn({ username: creds.username, password: 'wrong-password-1' });
    const failTimes = async (count) => {
      for (let i = 0; i < count; i += 1) {
        await expect(wrong()).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
      }
    };

    beforeEach(addFounder);

    it('locks on the fifth wrong password and then refuses the right one', async () => {
      await failTimes(4);
      await expect(wrong()).rejects.toMatchObject({ status: 423, code: 'ACCOUNT_LOCKED' });

      const res = await post({ identifier: creds.email, password: creds.password });
      expect(res.status).toBe(423);
      expect(res.body.code).toBe('ACCOUNT_LOCKED');
    });

    it('starts counting again after a successful sign-in', async () => {
      await failTimes(4);
      await h.signIn(creds);
      await failTimes(4);
      await expect(h.signIn(creds)).resolves.toMatchObject({ user: { username: 'founder' } });
    });

    it('counts guesses made at the same moment', async () => {
      await Promise.allSettled(Array.from({ length: 5 }, wrong));
      await expect(h.signIn(creds)).rejects.toMatchObject({ code: 'ACCOUNT_LOCKED' });
    });

    it('never locks an unknown username', async () => {
      for (let i = 0; i < 6; i += 1) {
        await expect(
          h.signIn({ username: 'nobody', password: 'wrong-password-1' }),
        ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
      }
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

  describe('change password (service)', () => {
    it('keeps the current session and revokes the others', async () => {
      const grant = await bootstrap();
      const current = await h.service.identifyAccess(grant.accessToken);
      const other = await h.signIn(creds);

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
