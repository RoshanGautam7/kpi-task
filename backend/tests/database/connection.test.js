// The application's own client, as the restricted role (B5, B7, B8).
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { UnsafeDatabaseRoleError } from '../../src/lib/databaseRole.js';
import { createDb } from '../../src/lib/db.js';
import { connectAdmin, connectRestricted } from './helpers/db.js';
import { createTenant, systemRole } from './helpers/fixtures.js';

let admin;
let db;
let a;
let b;

beforeAll(async () => {
  admin = await connectAdmin();
  (await connectRestricted()).end();
  db = createDb(inject('testUrl'));
  a = await createTenant(admin, 'alpha');
  b = await createTenant(admin, 'beta');
});
afterAll(async () => {
  await Promise.all([admin?.end(), db?.disconnect()]);
});

describe('connection and role check', () => {
  it('connects through the driver adapter with a restricted role', async () => {
    await expect(db.ping()).resolves.toBeUndefined();
  });

  it('rejects when the server is unreachable', async () => {
    const offline = createDb('postgresql://nobody:nothing@127.0.0.1:1/none');
    await expect(offline.ping()).rejects.toThrow();
    await offline.disconnect();
  });

  it('refuses a role that owns objects or bypasses security', async () => {
    const unsafe = createDb(inject('adminUrl'));
    await expect(unsafe.verifyRole()).rejects.toThrow(UnsafeDatabaseRoleError);
    await expect(unsafe.ping()).rejects.toThrow(UnsafeDatabaseRoleError);
    await unsafe.disconnect();
  });
});

describe('withContext', () => {
  const projects = (tx) => tx.project.findMany({ select: { workspaceId: true } });

  it('limits Prisma queries to the workspace', async () => {
    const rows = await db.withContext(a.context, projects);
    expect(new Set(rows.map((r) => r.workspaceId))).toEqual(new Set([a.workspaceId]));
  });

  it('leaves nothing behind after commit, rollback or reuse of the connection', async () => {
    await db.withContext(a.context, projects);
    await expect(
      db.withContext(b.context, async () => {
        throw new Error('stop');
      }),
    ).rejects.toThrow('stop');
    // Parallel transactions force pooled connections to be shared and reused.
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) => db.withContext(i % 2 ? a.context : b.context, projects)),
    );
    results.forEach((rows, i) => {
      const own = i % 2 ? a.workspaceId : b.workspaceId;
      expect(new Set(rows.map((r) => r.workspaceId))).toEqual(new Set([own]));
    });
    const after = await db.withContext({ userId: randomUUID() }, projects);
    expect(after).toEqual([]);
  });

  it('refuses nesting and invalid values', async () => {
    await expect(
      db.withContext(a.context, () => db.withContext(b.context, projects)),
    ).rejects.toThrow('nested');
    await expect(db.withContext({}, projects)).rejects.toThrow();
    await expect(db.withContext({ userId: 'not-a-uuid' }, projects)).rejects.toThrow();
    await expect(db.withContext({ ...a.context, extra: 1 }, projects)).rejects.toThrow();
  });

  it('creates a workspace with its Owner', async () => {
    const workspaceId = randomUUID();
    const roleId = await systemRole(admin, 'WORKSPACE', 'owner');
    await db.withContext({ userId: a.spare.id, workspaceId }, async (tx) => {
      await tx.workspace.create({ data: { id: workspaceId, name: 'New', slug: workspaceId } });
      const member = await tx.workspaceMember.create({
        data: { workspaceId, userId: a.spare.id },
      });
      await tx.workspaceMemberRole.create({
        data: { workspaceId, workspaceMemberId: member.id, roleId },
      });
    });
    const mine = await db.withContext({ userId: a.spare.id }, (tx) => tx.workspace.findMany());
    expect(mine.map((w) => w.id)).toContain(workspaceId);
  });

  it('accepts an invitation', async () => {
    const found = await db.withContext(
      { userId: b.spare.id },
      (tx) => tx.$queryRaw`SELECT * FROM find_invitation(${a.invitation.token_hash})`,
    );
    const [{ id, workspace_id: workspaceId, role_id: roleId }] = found;
    await db.withContext({ userId: b.spare.id, workspaceId }, async (tx) => {
      const member = await tx.workspaceMember.create({
        data: { workspaceId, userId: b.spare.id },
      });
      await tx.workspaceMemberRole.create({
        data: { workspaceId, workspaceMemberId: member.id, roleId },
      });
      await tx.workspaceInvitation.update({ where: { id }, data: { acceptedAt: new Date() } });
    });
  });

  it('creates, updates and deletes with database ids and timestamps', async () => {
    await db.withContext(a.context, async (tx) => {
      const created = await tx.personalTask.create({
        data: { userId: a.owner.id, title: 'prisma', updatedAt: new Date('2000-01-01') },
      });
      expect(created.id).toMatch(/^[0-9a-f-]{36}$/);
      expect(created.updatedAt.getFullYear()).toBeGreaterThan(2000);
      const updated = await tx.personalTask.update({
        where: { id: created.id },
        data: { title: 'changed' },
      });
      expect(updated.title).toBe('changed');
      await tx.personalTask.delete({ where: { id: created.id } });
    });
  });

  it('writes outbox and platform audit rows without reading them back', async () => {
    const event = () => ({ topic: 't', payload: {}, dedupeKey: randomUUID() });
    await db.withContext(a.context, (tx) =>
      tx.outboxEvent.createMany({ data: [{ ...event(), workspaceId: a.workspaceId }] }),
    );
    await db.withContext({ userId: a.owner.id }, (tx) =>
      tx.auditLog.createMany({ data: [{ action: 'login', actorUserId: a.owner.id }] }),
    );
    await expect(
      db.withContext(a.context, (tx) =>
        tx.outboxEvent.create({ data: { ...event(), workspaceId: a.workspaceId } }),
      ),
    ).rejects.toThrow();
  });
});
