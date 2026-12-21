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
const founder = { email: 'founder@team.test', password: 'bootstrap-pass-9', fullName: 'Founder' };

describe.skipIf(!RUN_DB)('invitations (integration)', () => {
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

  // Registers the first member and signs them in.
  const asFounder = async () => {
    await h.service.register(founder, meta);
    const grant = await h.service.login({ email: founder.email, password: founder.password }, meta);
    h.mails.length = 0;
    return grant;
  };

  const invite = async (grant, email) => {
    await h.service.createInvitation({ email }, grant.user.id, meta);
    const token = tokenFromMail(h.mails.find((m) => tokenFromMail(m)));
    h.mails.length = 0;
    return token;
  };

  it('a member invites a teammate who then accepts and is signed in', async () => {
    const grant = await asFounder();
    const token = await invite(grant, 'teammate@team.test');
    expect(token).toBeTruthy();

    expect(await h.service.lookupInvitation({ token })).toEqual({ email: 'teammate@team.test' });

    const accepted = await h.service.acceptInvitation(
      { token, password: 'teammate-pass-1', fullName: 'New Teammate' },
      meta,
    );
    expect(accepted.user.email).toBe('teammate@team.test');
    expect(accepted.user.emailVerified).toBe(true); // accepting proves the address
    expect(accepted.accessToken).toBeTruthy();

    // The new member can sign in on their own.
    const login = await h.service.login(
      { email: 'teammate@team.test', password: 'teammate-pass-1' },
      meta,
    );
    expect(login.user.id).toBe(accepted.user.id);
  });

  it('consumes the invitation so its token cannot be reused', async () => {
    const grant = await asFounder();
    const token = await invite(grant, 'teammate@team.test');
    await h.service.acceptInvitation(
      { token, password: 'teammate-pass-1', fullName: 'New Teammate' },
      meta,
    );

    await expect(h.service.lookupInvitation({ token })).rejects.toMatchObject({
      code: 'INVALID_TOKEN',
    });
    await expect(
      h.service.acceptInvitation({ token, password: 'another-pass-1', fullName: 'Impostor' }, meta),
    ).rejects.toMatchObject({ code: 'INVALID_TOKEN' });
  });

  it('refuses to invite an address that already has an account', async () => {
    const grant = await asFounder();
    await expect(
      h.service.createInvitation({ email: founder.email }, grant.user.id, meta),
    ).rejects.toMatchObject({ code: 'ALREADY_MEMBER' });
  });

  it('lists pending invitations and drops them once revoked', async () => {
    const grant = await asFounder();
    await h.service.createInvitation({ email: 'a@team.test' }, grant.user.id, meta);
    await h.service.createInvitation({ email: 'b@team.test' }, grant.user.id, meta);

    const pending = await h.service.listInvitations({ page: 1, pageSize: 20 });
    expect(pending.meta.total).toBe(2);
    const emails = pending.items.map((i) => i.email).sort();
    expect(emails).toEqual(['a@team.test', 'b@team.test']);
    expect(pending.items[0].invitedBy).toBe('Founder');

    const target = pending.items.find((i) => i.email === 'a@team.test');
    await h.service.revokeInvitation(grant.user.id, target.id, meta);

    const after = await h.service.listInvitations({ page: 1, pageSize: 20 });
    expect(after.meta.total).toBe(1);
    expect(after.items[0].email).toBe('b@team.test');
  });

  it('re-issuing an invitation invalidates the previous token', async () => {
    const grant = await asFounder();
    const first = await invite(grant, 'teammate@team.test');
    const second = await invite(grant, 'teammate@team.test');
    expect(second).not.toBe(first);

    await expect(h.service.lookupInvitation({ token: first })).rejects.toMatchObject({
      code: 'INVALID_TOKEN',
    });
    expect(await h.service.lookupInvitation({ token: second })).toEqual({
      email: 'teammate@team.test',
    });
  });

  it('rejects revoking an unknown invitation', async () => {
    const grant = await asFounder();
    await expect(
      h.service.revokeInvitation(grant.user.id, '00000000-0000-0000-0000-000000000000', meta),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  describe('HTTP wiring', () => {
    it('creates an invitation for a signed-in member and accepts it over HTTP', async () => {
      const grant = await asFounder();

      const created = await request(h.app)
        .post('/api/v1/auth/invitations')
        .set('Origin', ORIGIN)
        .set('Authorization', `Bearer ${grant.accessToken}`)
        .send({ email: 'teammate@team.test' });
      expect(created.status).toBe(201);
      expect(created.body.data.invitation.email).toBe('teammate@team.test');

      const token = tokenFromMail(h.mails.find((m) => tokenFromMail(m)));
      const accepted = await request(h.app)
        .post('/api/v1/auth/invitations/accept')
        .set('Origin', ORIGIN)
        .send({ token, password: 'teammate-pass-1', fullName: 'New Teammate' });

      expect(accepted.status).toBe(200);
      expect(accepted.body.data.user.email).toBe('teammate@team.test');
      expect(accepted.headers['set-cookie'].join()).toContain('wf_refresh');
    });

    it('refuses to create an invitation without authentication', async () => {
      await asFounder();
      const res = await request(h.app)
        .post('/api/v1/auth/invitations')
        .set('Origin', ORIGIN)
        .send({ email: 'teammate@team.test' });
      expect(res.status).toBe(401);
    });
  });
});
