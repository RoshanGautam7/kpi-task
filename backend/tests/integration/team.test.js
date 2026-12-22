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

describe.skipIf(!RUN_DB)('team members (integration)', () => {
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

  // Registers the founder, signs them in, then invites and accepts a teammate.
  const seedTeam = async () => {
    await h.service.register(founder, meta);
    const owner = await h.service.login({ email: founder.email, password: founder.password }, meta);
    h.mails.length = 0; // drop the verification email, which also carries a token
    await h.service.createInvitation({ email: 'mate@team.test' }, owner.user.id, meta);
    const token = tokenFromMail(h.mails.find((m) => tokenFromMail(m)));
    const mate = await h.service.acceptInvitation(
      { token, password: 'teammate-pass-1', fullName: 'Team Mate' },
      meta,
    );
    h.mails.length = 0;
    return { owner, mate };
  };

  it('lists every member, active ones first', async () => {
    const { owner } = await seedTeam();
    const { items } = await h.team.listMembers();

    expect(items).toHaveLength(2);
    expect(items.map((m) => m.email)).toEqual(['founder@team.test', 'mate@team.test']);
    expect(items[0]).toMatchObject({ id: owner.user.id, fullName: 'Founder', status: 'ACTIVE' });
    expect(items[0]).not.toHaveProperty('passwordHash');
  });

  it('removes a member, ends their sessions and blocks sign-in', async () => {
    const { owner, mate } = await seedTeam();

    await h.team.removeMember(owner.user.id, mate.user.id, meta);

    const { items } = await h.team.listMembers();
    expect(items.find((m) => m.id === mate.user.id).status).toBe('DEACTIVATED');

    // Their refresh token no longer works...
    await expect(
      h.service.refresh({ refreshToken: mate.refreshToken, csrfToken: mate.csrfToken }, meta),
    ).rejects.toMatchObject({ code: 'SESSION_INVALID' });
    // ...and they cannot sign in again.
    await expect(
      h.service.login({ email: 'mate@team.test', password: 'teammate-pass-1' }, meta),
    ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
  });

  it('revokes invitations the removed member had sent', async () => {
    const { owner, mate } = await seedTeam();
    await h.service.createInvitation({ email: 'friend@team.test' }, mate.user.id, meta);
    const token = tokenFromMail(h.mails.find((m) => tokenFromMail(m)));

    await h.team.removeMember(owner.user.id, mate.user.id, meta);

    await expect(h.service.lookupInvitation({ token })).rejects.toMatchObject({
      code: 'INVALID_TOKEN',
    });
  });

  it('refuses to let a member remove themselves', async () => {
    const { owner } = await seedTeam();
    await expect(h.team.removeMember(owner.user.id, owner.user.id, meta)).rejects.toMatchObject({
      code: 'CANNOT_REMOVE_SELF',
    });
  });

  it('treats an unknown or already-removed member as not found', async () => {
    const { owner, mate } = await seedTeam();
    await h.team.removeMember(owner.user.id, mate.user.id, meta);

    await expect(h.team.removeMember(owner.user.id, mate.user.id, meta)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    await expect(
      h.team.removeMember(owner.user.id, '00000000-0000-0000-0000-000000000000', meta),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  describe('HTTP wiring', () => {
    it('lists members and removes one for a signed-in member', async () => {
      const { owner, mate } = await seedTeam();

      const list = await request(h.app)
        .get('/api/v1/team/members')
        .set('Authorization', `Bearer ${owner.accessToken}`);
      expect(list.status).toBe(200);
      expect(list.body.data.items).toHaveLength(2);

      const removed = await request(h.app)
        .delete(`/api/v1/team/members/${mate.user.id}`)
        .set('Origin', ORIGIN)
        .set('Authorization', `Bearer ${owner.accessToken}`);
      expect(removed.status).toBe(200);

      const after = await h.team.listMembers();
      expect(after.items.find((m) => m.id === mate.user.id).status).toBe('DEACTIVATED');
    });

    it('requires authentication to view the roster', async () => {
      await seedTeam();
      const res = await request(h.app).get('/api/v1/team/members');
      expect(res.status).toBe(401);
    });
  });
});
