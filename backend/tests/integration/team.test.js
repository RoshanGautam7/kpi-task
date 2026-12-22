import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  buildIntegration,
  createAdmin,
  founder,
  mate,
  meta,
  RUN_DB,
  truncateAll,
} from './helpers.js';

const ORIGIN = 'http://localhost:5173';
const UNKNOWN = '00000000-0000-0000-0000-000000000000';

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
    await truncateAll(admin);
  });

  const seedTeam = async () => {
    await h.team.addMember(null, founder, meta);
    const owner = await h.signIn(founder);
    const member = await h.team.addMember(owner.user.id, mate, meta);
    return { owner, member };
  };
  const refresh = (grant) =>
    h.service.refresh({ refreshToken: grant.refreshToken, csrfToken: grant.csrfToken }, meta);
  const lockOut = async ({ username }) => {
    for (let i = 0; i < 5; i += 1) {
      await h.signIn({ username, password: 'wrong-password-1' }).catch(() => {});
    }
  };

  it('adds a member who can sign in straight away', async () => {
    await seedTeam();
    const { items } = await h.team.listMembers();

    expect(items.map((m) => m.username)).toEqual(['founder', 'mate']);
    expect(items[1]).toMatchObject({ email: mate.email, status: 'ACTIVE', locked: false });
    expect(items[1]).not.toHaveProperty('passwordHash');
    await expect(h.signIn(mate)).resolves.toMatchObject({ user: { username: 'mate' } });
  });

  it('refuses an email or username that is in use', async () => {
    const { owner } = await seedTeam();
    await expect(
      h.team.addMember(owner.user.id, { ...mate, username: 'other' }, meta),
    ).rejects.toMatchObject({ code: 'ALREADY_MEMBER' });
    await expect(
      h.team.addMember(owner.user.id, { ...mate, email: 'other@team.test' }, meta),
    ).rejects.toMatchObject({ code: 'USERNAME_TAKEN' });
  });

  it('shows a locked member and lets a teammate unlock them', async () => {
    const { owner, member } = await seedTeam();
    await lockOut(mate);
    expect((await h.team.listMembers()).items[1].locked).toBe(true);
    await expect(h.signIn(mate)).rejects.toMatchObject({ code: 'ACCOUNT_LOCKED' });

    await h.team.unlockMember(owner.user.id, member.id, meta);

    expect((await h.team.listMembers()).items[1].locked).toBe(false);
    await expect(h.signIn(mate)).resolves.toMatchObject({ user: { id: member.id } });
  });

  it('lets a teammate set a new password, which unlocks and signs out', async () => {
    const { owner, member } = await seedTeam();
    const before = await h.signIn(mate);
    await lockOut(mate);

    await h.team.setMemberPassword(owner.user.id, member.id, { password: 'fresh-pass-22' }, meta);

    await expect(refresh(before)).rejects.toMatchObject({ code: 'SESSION_INVALID' });
    await expect(h.signIn(mate)).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
    await expect(h.signIn({ ...mate, password: 'fresh-pass-22' })).resolves.toBeTruthy();
  });

  it('removes a member, ends their sessions and blocks sign-in', async () => {
    const { owner, member } = await seedTeam();
    const session = await h.signIn(mate);

    await h.team.removeMember(owner.user.id, member.id, meta);

    await expect(refresh(session)).rejects.toMatchObject({ code: 'SESSION_INVALID' });
    await expect(h.signIn(mate)).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
  });

  it('brings a removed member back when their email is added again', async () => {
    const { owner, member } = await seedTeam();
    await lockOut(mate);
    await h.team.removeMember(owner.user.id, member.id, meta);

    const restored = await h.team.addMember(
      owner.user.id,
      { ...mate, password: 'second-time-9' },
      meta,
    );

    expect(restored).toMatchObject({ id: member.id, status: 'ACTIVE', locked: false });
    await expect(h.signIn({ ...mate, password: 'second-time-9' })).resolves.toBeTruthy();
  });

  it.each([
    ['unlock', (actor, id) => h.team.unlockMember(actor, id, meta)],
    [
      're-password',
      (actor, id) => h.team.setMemberPassword(actor, id, { password: 'x'.repeat(12) }, meta),
    ],
    ['remove', (actor, id) => h.team.removeMember(actor, id, meta)],
  ])('will not %s yourself or an unknown member', async (_label, act) => {
    const { owner } = await seedTeam();
    await expect(act(owner.user.id, owner.user.id)).rejects.toMatchObject({
      code: 'NOT_ON_YOURSELF',
    });
    await expect(act(owner.user.id, UNKNOWN)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  describe('HTTP wiring', () => {
    const as = (grant, method, path) => {
      const agent = request(h.app);
      return agent[method](`/api/v1/team/members${path}`)
        .set('Origin', ORIGIN)
        .set('Authorization', `Bearer ${grant.accessToken}`);
    };

    it('adds, unlocks, re-passwords and removes for a signed-in member', async () => {
      await h.team.addMember(null, founder, meta);
      const owner = await h.signIn(founder);

      const added = await as(owner, 'post', '').send(mate);
      expect(added.status).toBe(201);
      const { id } = added.body.data.member;

      expect((await as(owner, 'post', `/${id}/unlock`).send({})).status).toBe(200);
      expect(
        (await as(owner, 'patch', `/${id}/password`).send({ password: 'fresh-pass-22' })).status,
      ).toBe(200);
      expect((await as(owner, 'delete', `/${id}`)).status).toBe(200);
    });

    it('rejects a weak password and a username containing @', async () => {
      await h.team.addMember(null, founder, meta);
      const owner = await h.signIn(founder);

      const res = await as(owner, 'post', '').send({ ...mate, username: 'a@b', password: 'short' });

      expect(res.status).toBe(400);
      expect(res.body.errors.map((e) => e.field).sort()).toEqual([
        'body.password',
        'body.username',
      ]);
    });

    it('requires authentication', async () => {
      await seedTeam();
      expect((await request(h.app).get('/api/v1/team/members')).status).toBe(401);
      const res = await request(h.app)
        .post('/api/v1/team/members')
        .set('Origin', ORIGIN)
        .send(mate);
      expect(res.status).toBe(401);
    });
  });
});
