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
import { createMeetingService } from '../../src/modules/work/meeting.service.js';
import { createCheckinService } from '../../src/modules/work/checkin.service.js';

const ORIGIN = 'http://localhost:5173';
const UNKNOWN = '00000000-0000-0000-0000-000000000000';
const TODAY = '2030-06-15';
const third = {
  email: 'third@team.test',
  username: 'third',
  password: 'third-member-pass',
  fullName: 'Third Person',
};

const projectInput = {
  name: 'Website',
  description: '',
  status: 'ACTIVE',
  priority: 'MEDIUM',
  startDate: null,
  dueDate: null,
  memberIds: [],
};
const taskInput = {
  title: 'Write copy',
  description: '',
  projectId: null,
  status: 'PENDING',
  priority: 'MEDIUM',
  dueDate: null,
  assigneeIds: [],
};
const listInput = {
  page: 1,
  pageSize: 100,
  scope: 'all',
  state: 'all',
  sort: 'due',
  today: TODAY,
};

describe.skipIf(!RUN_DB)('projects and tasks (integration)', () => {
  let h;
  let admin;
  let me;
  let other;
  let outsider;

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
    me = (await h.team.addMember(null, founder, meta)).id;
    other = (await h.team.addMember(null, mate, meta)).id;
    outsider = (await h.team.addMember(null, third, meta)).id;
  });

  // Nobody can add themselves, so the default actor is someone not being added.
  const notIn = (ids = []) => [me, other, outsider].find((id) => !ids.includes(id));
  const project = (data, userId = notIn(data?.memberIds)) =>
    h.work.projects.create(userId, { ...projectInput, ...data });
  const task = (data, userId = notIn(data?.assigneeIds)) =>
    h.work.tasks.create(userId, { ...taskInput, ...data });
  const list = async (query, userId = me) =>
    (await h.work.tasks.list(userId, { ...listInput, ...query })).items.map((t) => t.title);

  describe('self-assignment', () => {
    const refused = (field) => ({ errors: [expect.objectContaining({ field })] });

    it('leaves the creator off a new project and will not let them join it', async () => {
      const created = await project({ memberIds: [other] }, me);
      expect(created.members.map((m) => m.id)).toEqual([other]);

      await expect(project({ memberIds: [me] }, me)).rejects.toMatchObject(
        refused('body.memberIds'),
      );
      await expect(
        h.work.projects.update(me, created.id, { memberIds: [other, me] }),
      ).rejects.toMatchObject(refused('body.memberIds'));
      const joined = await h.work.projects.update(other, created.id, { memberIds: [other, me] });
      expect(joined.members.map((m) => m.id).sort()).toEqual([me, other].sort());
    });

    it('will not let someone assign a task to themselves', async () => {
      await expect(task({ assigneeIds: [me] }, me)).rejects.toMatchObject(
        refused('body.assigneeIds'),
      );
      const open = await task({}, me);
      await expect(h.work.tasks.update(me, open.id, { assigneeIds: [me] })).rejects.toMatchObject(
        refused('body.assigneeIds'),
      );
      // Kept when already there, so other edits to the task still save.
      const given = await task({ assigneeIds: [me] }, other);
      const saved = await h.work.tasks.update(me, given.id, { assigneeIds: [me, other] });
      expect(saved.assignees).toHaveLength(2);
    });
  });

  describe('projects', () => {
    it('records the creation', async () => {
      const created = await project({ memberIds: [other] });

      expect(created.members.map((m) => m.username)).toEqual(['mate']);
      expect(created.progress).toEqual({ total: 0, completed: 0, percent: 0 });
      const history = await h.work.projects.activity(created.id, { page: 1, pageSize: 10 });
      expect(history.items.map((a) => a.action)).toEqual(['project.created']);
    });

    it('measures progress over tasks that were not cancelled', async () => {
      const { id } = await project();
      await task({ projectId: id, status: 'COMPLETED' });
      await task({ projectId: id });
      await task({ projectId: id, status: 'CANCELLED' });

      const { progress } = await h.work.projects.get(id);
      expect(progress).toEqual({ total: 2, completed: 1, percent: 50 });
    });

    it('keeps a member who still has open work on it', async () => {
      const { id } = await project({ memberIds: [other] });
      const open = await task({ projectId: id, assigneeIds: [other] });

      await expect(h.work.projects.update(me, id, { memberIds: [] })).rejects.toMatchObject({
        code: 'MEMBER_HAS_TASKS',
      });

      await h.work.tasks.update(me, open.id, { assigneeIds: [] });
      const updated = await h.work.projects.update(me, id, { memberIds: [] });
      expect(updated.members).toEqual([]);
    });

    it('rejects a due date before the start date', async () => {
      const { id } = await project({ startDate: '2030-05-01' });
      await expect(h.work.projects.update(me, id, { dueDate: '2030-04-01' })).rejects.toMatchObject(
        { code: 'VALIDATION_ERROR' },
      );
    });

    it('freezes tasks while archived and hides them from the overview lists', async () => {
      const { id } = await project({ memberIds: [me] });
      const created = await task({ projectId: id, assigneeIds: [me] });
      await h.work.projects.archive(me, id);

      await expect(
        h.work.tasks.update(me, created.id, { status: 'COMPLETED' }),
      ).rejects.toMatchObject({ code: 'PROJECT_ARCHIVED' });
      await expect(task({ projectId: id })).rejects.toMatchObject({ code: 'PROJECT_ARCHIVED' });
      expect(await list({ scope: 'mine' })).toEqual([]);
      expect(await list({ projectId: id })).toEqual(['Write copy']);

      await h.work.projects.restore(me, id);
      expect(await list({ scope: 'mine' })).toEqual(['Write copy']);
    });
  });

  describe('task visibility', () => {
    it('keeps a personal task to its creator and assignees', async () => {
      const mine = await task({ title: 'Private' });
      const shared = await task({ title: 'Pair', assigneeIds: [other] });

      expect(await list({}, outsider)).toEqual([]);
      expect(await list({}, other)).toEqual(['Pair']);
      await expect(h.work.tasks.get(other, mine.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
      for (const attempt of [
        () => h.work.tasks.update(outsider, shared.id, { title: 'Taken' }),
        () => h.work.tasks.addComment(outsider, shared.id, { body: 'hi' }),
        () => h.work.tasks.addChecklistItem(outsider, shared.id, { title: 'x' }),
        () => h.work.tasks.archive(outsider, shared.id),
      ]) {
        await expect(attempt()).rejects.toMatchObject({ code: 'NOT_FOUND' });
      }
      const { activity } = await h.work.dashboard.summary(outsider, { today: TODAY });
      expect(activity).toEqual([]);
    });

    it('shows project tasks to the whole team', async () => {
      const { id } = await project();
      await task({ projectId: id });
      expect(await list({}, outsider)).toEqual(['Write copy']);
    });
  });

  describe('tasks', () => {
    it('records who was assigned', async () => {
      const { id } = await project({ memberIds: [me, other] });
      const created = await task({ projectId: id, assigneeIds: [me, other] });

      const assigned = created.activity.find((a) => a.action === 'task.assigned');
      expect(assigned.detail).toEqual({ added: ['Founder', 'Team Mate'], removed: [] });
    });

    it('assigns a project task only to people on the project', async () => {
      const { id } = await project({ memberIds: [other] });
      const refused = { errors: [expect.objectContaining({ field: 'body.assigneeIds' })] };

      await expect(task({ projectId: id, assigneeIds: [outsider] })).rejects.toMatchObject(refused);
      const open = await task({ projectId: id });
      await expect(
        h.work.tasks.update(me, open.id, { assigneeIds: [other, outsider] }),
      ).rejects.toMatchObject(refused);
      expect((await h.work.projects.get(id)).members.map((m) => m.id)).not.toContain(outsider);
      // A personal task is not tied to a project, so anyone can have it.
      await expect(task({ assigneeIds: [outsider] })).resolves.toBeTruthy();
    });

    it('will not assign a removed or unknown person', async () => {
      await h.team.removeMember(me, outsider, meta);
      for (const assigneeId of [outsider, UNKNOWN]) {
        await expect(task({ assigneeIds: [assigneeId] })).rejects.toMatchObject({
          code: 'VALIDATION_ERROR',
        });
      }
      expect(await list({})).toEqual([]);
    });

    it('stamps completion, clears it on reopening and keeps both in history', async () => {
      const created = await task();
      const done = await h.work.tasks.update(me, created.id, { status: 'COMPLETED' });
      expect(done.completedAt).toBeInstanceOf(Date);

      const reopened = await h.work.tasks.update(me, created.id, { status: 'IN_PROGRESS' });
      expect(reopened.completedAt).toBeNull();
      expect(reopened.activity.map((a) => a.action)).toEqual(
        expect.arrayContaining(['task.completed', 'task.reopened']),
      );
    });

    it('filters mine, overdue and completed by calendar date', async () => {
      await task({ title: 'Late', dueDate: '2030-06-14', assigneeIds: [me] });
      await task({ title: 'Today', dueDate: TODAY, assigneeIds: [me] });
      await task({ title: 'Done', dueDate: '2030-06-01', status: 'COMPLETED', assigneeIds: [me] });
      await task({ title: 'Theirs', assigneeIds: [other] });
      await task({ title: 'Note to self' });

      expect(await list({ scope: 'mine', state: 'open' })).toEqual([
        'Late',
        'Today',
        'Note to self',
      ]);
      expect(await list({ scope: 'mine', state: 'overdue' })).toEqual(['Late']);
      expect(await list({ state: 'completed' })).toEqual(['Done']);
      expect(await list({ search: 'thei' })).toEqual(['Theirs']);
    });

    it('archives instead of deleting, and restores', async () => {
      const created = await task();
      await h.work.tasks.archive(me, created.id);
      expect(await list({})).toEqual([]);
      expect(await list({ state: 'archived' })).toEqual(['Write copy']);
      await h.work.tasks.restore(me, created.id);
      expect(await list({})).toEqual(['Write copy']);
    });

    it('manages a checklist', async () => {
      const { id } = await task();
      const added = await h.work.tasks.addChecklistItem(me, id, { title: 'Draft' });
      const [item] = added.checklistItems;

      const ticked = await h.work.tasks.updateChecklistItem(me, id, item.id, { done: true });
      expect(ticked.checklist).toEqual({ total: 1, done: 1 });
      const emptied = await h.work.tasks.removeChecklistItem(me, id, item.id);
      expect(emptied.checklist).toEqual({ total: 0, done: 0 });
    });

    it('lets only the author change a comment', async () => {
      const { id } = await task({ assigneeIds: [other] });
      const commented = await h.work.tasks.addComment(me, id, { body: 'First' });
      const [comment] = commented.comments;

      await expect(
        h.work.tasks.updateComment(other, id, comment.id, { body: 'Edited' }),
      ).rejects.toMatchObject({ code: 'NOT_YOUR_COMMENT' });
      await expect(h.work.tasks.removeComment(other, id, comment.id)).rejects.toMatchObject({
        code: 'NOT_YOUR_COMMENT',
      });
      const removed = await h.work.tasks.removeComment(me, id, comment.id);
      expect(removed.comments).toEqual([]);
    });
  });

  it('summarises the dashboard without counting other people’s personal tasks', async () => {
    const { id } = await project({ memberIds: [me, other] });
    await task({ projectId: id, assigneeIds: [me], dueDate: '2030-06-01' });
    await task({ projectId: id, assigneeIds: [other], dueDate: '2030-06-18' });
    await task({ title: 'Private', assigneeIds: [me], dueDate: '2030-06-18' });

    const summary = await h.work.dashboard.summary(me, { today: TODAY });

    expect(summary.counts).toEqual({
      open: 2,
      overdue: 1,
      dueSoon: 1,
      completed: 0,
      activeProjects: 1,
    });
    expect(summary.upcoming.map((t) => t.title)).toEqual(['Write copy', 'Private']);
    const load = Object.fromEntries(summary.workload.map((w) => [w.person.username, w.open]));
    expect(load).toEqual({ founder: 1, mate: 1, third: 0 });
    const theirs = await h.work.dashboard.summary(other, { today: TODAY });
    expect(JSON.stringify(theirs)).toContain('Private');
    const unrelated = await h.work.dashboard.summary(outsider, { today: TODAY });
    expect(JSON.stringify(unrelated)).not.toContain('Private');
  });

  describe('deleting', () => {
    const PDF = Buffer.from('%PDF-1.7 test');
    const count = async (table) =>
      Number((await admin.query(`SELECT count(*) FROM ${table}`)).rows[0].count);

    it('removes a task with everything on it and notes who did it', async () => {
      const created = await task({ assigneeIds: [me], checklist: ['one', 'two'] });
      await h.work.tasks.addComment(me, created.id, { body: 'note' });
      await h.work.tasks.addFile(me, created.id, { name: 'a.pdf', data: PDF });

      await h.work.tasks.remove(me, created.id, meta);

      for (const table of [
        'tasks',
        'task_assignees',
        'checklist_items',
        'comments',
        'attachments',
        'attachment_contents',
        'activities',
      ]) {
        expect([table, await count(table)]).toEqual([table, 0]);
      }
      const audit = await admin.query(
        "SELECT actor_user_id, metadata FROM audit_logs WHERE action = 'task.deleted'",
      );
      expect(audit.rows).toEqual([{ actor_user_id: me, metadata: expect.anything() }]);
      expect(audit.rows[0].metadata.title).toBe('Write copy');
    });

    it('removes a project and its tasks while nothing in it is completed', async () => {
      const { id, deletable } = await project();
      expect(deletable).toBe(true);
      await task({ projectId: id });
      const kept = await task({ title: 'Elsewhere' });

      await h.work.projects.remove(me, id, meta);

      await expect(h.work.projects.get(id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
      expect(await list({})).toEqual([kept.title]);
    });

    it('keeps a project that has a completed task, even an archived one', async () => {
      const { id } = await project();
      const done = await task({ projectId: id, status: 'COMPLETED' });
      await h.work.tasks.archive(me, done.id);

      expect((await h.work.projects.get(id)).deletable).toBe(false);
      await expect(h.work.projects.remove(me, id, meta)).rejects.toMatchObject({
        code: 'PROJECT_HAS_COMPLETED_TASKS',
      });
      expect(await count('projects')).toBe(1);
    });

    it('will not let someone delete a task they cannot see', async () => {
      const mine = await task({ title: 'Private' });
      await expect(h.work.tasks.remove(outsider, mine.id, meta)).rejects.toMatchObject({
        code: 'NOT_FOUND',
      });
    });

    it('still cannot delete history directly', async () => {
      await task();
      await expect(h.db.transaction((tx) => tx.activity.deleteMany())).rejects.toThrow();
      expect(await count('activities')).toBe(1);
    });
  });

  describe('files and checklists', () => {
    const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 1, 2, 3]);

    it('keeps checklist items in the order they were typed', async () => {
      const created = await task({ checklist: ['first', 'second', 'third'] });
      expect(created.checklistItems.map((item) => item.title)).toEqual([
        'first',
        'second',
        'third',
      ]);
    });

    it('lets an assignee upload, download and remove a file', async () => {
      const { id } = await task({ assigneeIds: [other] });
      const updated = await h.work.tasks.addFile(other, id, { name: 'Shot.PNG', data: PNG });
      const [file] = updated.attachments;

      expect(file).toMatchObject({ name: 'Shot.PNG', size: PNG.length });
      expect(updated.attachmentCount).toBe(1);
      const got = await h.work.tasks.getFile(me, id, file.id);
      expect(got.contentType).toBe('image/png');
      expect(got.data.equals(PNG)).toBe(true);
      await expect(h.work.tasks.getFile(outsider, id, file.id)).rejects.toMatchObject({
        code: 'NOT_FOUND',
      });

      const removed = await h.work.tasks.removeFile(me, id, file.id);
      expect(removed.attachments).toEqual([]);
    });

    it.each([
      ['a program', 'setup.exe', Buffer.from('MZ')],
      ['a script', 'page.html', Buffer.from('<script>')],
      ['a vector image', 'logo.svg', Buffer.from('<svg/>')],
      ['a renamed program', 'photo.png', Buffer.from('MZ')],
      ['a binary posing as text', 'notes.txt', Buffer.from([65, 0, 66])],
      ['a file with no extension', 'pdf', Buffer.from('%PDF')],
      ['an empty file', 'a.txt', Buffer.alloc(0)],
    ])('refuses %s', async (_label, name, data) => {
      const { id } = await task();
      await expect(async () => h.work.tasks.addFile(me, id, { name, data })).rejects.toMatchObject({
        code: 'VALIDATION_ERROR',
      });
    });
  });

  it('talks to the database in UTC, so instants are stored as they happened', async () => {
    const [{ zone }] = await h.db.transaction(
      (tx) => tx.$queryRaw`SELECT current_setting('TimeZone') AS zone`,
    );
    expect(zone).toBe('UTC');
  });

  describe('KPI', () => {
    // today is 15 June 2030
    let projectId;
    beforeEach(async () => {
      projectId = (await project({ memberIds: [me, other] })).id;
    });

    const due = (title, dueDate, data) =>
      task({ title, dueDate, projectId, assigneeIds: [me], ...data });
    const done = async (title, dueDate, completedAt, data) => {
      const created = await due(title, dueDate, { status: 'COMPLETED', ...data });
      await admin.query('UPDATE tasks SET completed_at = $1 WHERE id = $2', [
        completedAt,
        created.id,
      ]);
      return created;
    };
    const report = (query) => h.work.kpi.report({ today: TODAY, ...query });
    const of = async (userId, query) =>
      (await report(query)).people.find((row) => row.person.id === userId);

    it('separates on time, late, overdue and not yet due', async () => {
      await done('early', '2030-06-10', '2030-06-08T10:00:00Z');
      await done('on the day', '2030-06-10', '2030-06-10T17:00:00Z');
      await done('late', '2030-06-10', '2030-06-13T10:00:00Z');
      await due('overdue', '2030-06-14');
      await due('due today', TODAY);
      await due('cancelled', '2030-06-01', { status: 'CANCELLED' });

      const mine = await of(me);
      expect(mine).toMatchObject({ onTime: 2, late: 1, overdue: 1, pending: 1, rate: 50 });
      expect(mine.missed.map((t) => [t.title, t.daysLate])).toEqual([
        ['late', 3],
        ['overdue', 1],
      ]);
      expect((await report()).team).toMatchObject({ onTime: 2, late: 1, overdue: 1, rate: 50 });
      expect(await of(other)).toMatchObject({ onTime: 0, rate: null, missed: [] });
    });

    it('counts a shared task for each person but once for the team', async () => {
      await done('together', '2030-06-10', '2030-06-09T10:00:00Z', { assigneeIds: [me, other] });

      expect(await of(me)).toMatchObject({ onTime: 1, rate: 100 });
      expect(await of(other)).toMatchObject({ onTime: 1, rate: 100 });
      expect((await report()).team.onTime).toBe(1);
    });

    it('judges the completion day in Nepal time', async () => {
      // 18:00 UTC on the 10th is 23:45 in Nepal; 19:00 is already the 11th.
      await done('before midnight', '2030-06-10', '2030-06-10T18:00:00Z');
      await done('after midnight', '2030-06-10', '2030-06-10T19:00:00Z');

      expect(await of(me)).toMatchObject({ onTime: 1, late: 1 });
    });

    it('picks tasks by their due date within the period', async () => {
      await done('may', '2030-05-31', '2030-05-30T10:00:00Z');
      await due('june', '2030-06-30');
      await due('long ago', '2030-01-01');

      expect(await report({ period: 'month' })).toMatchObject({
        from: '2030-06-01',
        to: '2030-06-30',
        team: { onTime: 0, pending: 1, overdue: 0 },
      });
      expect(await report({ period: 'last_month' })).toMatchObject({
        from: '2030-05-01',
        to: '2030-05-31',
        team: { onTime: 1 },
      });
      expect((await report({ period: 'last_90_days' })).team).toMatchObject({
        onTime: 1,
        overdue: 0,
      });
      expect((await report({ period: 'all' })).team).toMatchObject({
        onTime: 1,
        pending: 1,
        overdue: 1,
      });
    });

    it('reports work with no due date without scoring it', async () => {
      await done('whenever', null, '2030-06-02T10:00:00Z');
      await due('someday', null);

      expect(await of(me)).toMatchObject({ noDueDate: 1, onTime: 0, rate: null });
    });

    it('leaves out personal tasks and keeps finished work after archiving', async () => {
      await task({ title: 'private', dueDate: '2030-06-01', assigneeIds: [me] });
      const finished = await done('finished', '2030-06-10', '2030-06-09T10:00:00Z');
      const dropped = await due('dropped', '2030-06-01');
      await h.work.tasks.archive(me, finished.id);
      await h.work.tasks.archive(me, dropped.id);

      expect((await report()).team).toMatchObject({ onTime: 1, overdue: 0 });
    });
  });

  describe('check-ins', () => {
    let now;
    let checkins;
    beforeEach(() => {
      // 09:00 in Nepal on 15 June.
      now = new Date('2030-06-15T03:15:00Z');
      checkins = createCheckinService({ db: h.db, clock: () => now });
    });
    const after = async (seconds, userId = me) => {
      now = new Date(now.getTime() + seconds * 1000);
      await checkins.heartbeat(userId);
    };
    const of = async (userId, period) =>
      (await checkins.report({ period })).people.find((row) => row.person.id === userId);

    it('adds up time between signals and skips breaks', async () => {
      await after(0);
      await after(60);
      await after(60);
      await after(3600); // away for an hour
      await after(60);

      const mine = await of(me, 'today');
      expect(mine.activeSeconds).toBe(180);
      expect(mine.days).toEqual([
        {
          day: '2030-06-15',
          firstSeenAt: new Date('2030-06-15T03:15:00Z'),
          lastSeenAt: now,
          activeSeconds: 180,
        },
      ]);
      expect(mine).toMatchObject({ lastSeenAt: now, online: true });
      expect(await of(other, 'today')).toMatchObject({
        activeSeconds: 0,
        lastSeenAt: null,
        online: false,
      });
      now = new Date(now.getTime() + 600_000);
      expect((await of(me, 'today')).online).toBe(false);
    });

    it('does not count a second tab twice', async () => {
      await after(0);
      await after(60);
      await Promise.all([checkins.heartbeat(me), checkins.heartbeat(me)]);

      expect((await of(me, 'today')).activeSeconds).toBe(60);
    });

    it('starts a new day at midnight in Nepal and keeps the earlier one', async () => {
      now = new Date('2030-06-15T18:14:00Z'); // 23:59 in Nepal
      await after(0);
      await after(60);
      await after(60);

      expect(await of(me, 'today')).toMatchObject({ activeSeconds: 60 });
      expect((await of(me, 'week')).days.map((day) => day.day)).toEqual([
        '2030-06-16',
        '2030-06-15',
      ]);
    });

    it('is recorded and read over HTTP by members only', async () => {
      const { accessToken } = await h.signIn(founder);
      const send = (method, path) => {
        const agent = request(h.app);
        return agent[method](`/api/v1${path}`)
          .set('Origin', ORIGIN)
          .set('Authorization', `Bearer ${accessToken}`);
      };

      expect((await send('post', '/checkins/heartbeat').send({})).status).toBe(200);
      expect((await send('post', '/checkins/heartbeat').send({ seconds: 999 })).status).toBe(400);
      const report = await send('get', '/checkins?period=today');
      expect(report.body.data.people.find((row) => row.person.id === me).lastSeenAt).toBeTruthy();
      expect((await request(h.app).get('/api/v1/checkins')).status).toBe(401);
    });
  });

  describe('meetings', () => {
    let now;
    let meetings;
    beforeEach(() => {
      // 10:00 in Nepal on 15 June.
      now = new Date('2030-06-15T04:15:00Z');
      meetings = createMeetingService({ db: h.db, clock: () => now });
    });
    const later = (minutes) => {
      now = new Date(now.getTime() + minutes * 60_000);
    };
    const hold = async (attendeeIds) => {
      const { id } = await meetings.start(me);
      later(30);
      return meetings.end(me, id, { attendeeIds, notes: 'Plan' });
    };
    const names = (people) => people.map((p) => p.username);
    const history = async () => (await meetings.history({ page: 1, pageSize: 10 })).items;

    it('records when it ran, who came, and why others did not', async () => {
      await meetings.saveAbsence(other, { day: TODAY, reason: 'Doctor' });
      await hold([me]);

      const [meeting] = await history();
      expect(meeting).toMatchObject({ day: TODAY, notes: 'Plan' });
      expect(meeting.endedAt - meeting.startedAt).toBe(30 * 60_000);
      expect(names(meeting.attended)).toEqual(['founder']);
      expect(meeting.missed.map((m) => [m.person.username, m.reason, m.toldAfterwards])).toEqual([
        ['mate', 'Doctor', false],
        ['third', null, false],
      ]);
      const { summary, ongoing } = await meetings.overview();
      expect(ongoing).toBeNull();
      expect(summary.map((row) => [row.attended, row.missed, row.missedWithReason])).toEqual([
        [1, 0, 0],
        [0, 1, 1],
        [0, 1, 0],
      ]);
    });

    it('marks a reason given after the meeting', async () => {
      await hold([me, other]);
      later(60);
      await meetings.saveAbsence(outsider, { day: TODAY, reason: 'Power cut' });

      const [meeting] = await history();
      expect(meeting.missed).toEqual([
        expect.objectContaining({ reason: 'Power cut', toldAfterwards: true }),
      ]);
    });

    it('allows one meeting at a time and ends it only once', async () => {
      const results = await Promise.allSettled([meetings.start(me), meetings.start(other)]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      await expect(meetings.start(me)).rejects.toMatchObject({ code: 'MEETING_IN_PROGRESS' });

      const { ongoing } = await meetings.overview();
      await meetings.end(me, ongoing.id, { attendeeIds: [me], notes: '' });
      await expect(
        meetings.end(me, ongoing.id, { attendeeIds: [me], notes: '' }),
      ).rejects.toMatchObject({ code: 'MEETING_ENDED' });
      await expect(meetings.start(me)).resolves.toBeTruthy();
    });

    it('can be corrected and deleted', async () => {
      const { id } = await hold([me]);
      const fixed = await meetings.update(other, id, { attendeeIds: [me, other], notes: 'Edited' });
      expect(names(fixed.attended)).toEqual(['founder', 'mate']);
      expect(fixed.notes).toBe('Edited');
      await expect(
        meetings.update(me, id, { attendeeIds: [UNKNOWN], notes: '' }),
      ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });

      await meetings.remove(me, id, meta);
      expect(await history()).toEqual([]);
    });

    it('does not mark someone absent from meetings before they joined', async () => {
      await hold([me]);
      await h.team.addMember(null, { ...third, username: 'late', email: 'late@team.test' }, meta);

      const [meeting] = await history();
      expect(names(meeting.missed.map((m) => m.person))).toEqual(['mate', 'third']);
    });

    it('lets people change only their own notice, and keeps past ones', async () => {
      await meetings.saveAbsence(me, { day: TODAY, reason: 'First' });
      await meetings.saveAbsence(me, { day: TODAY, reason: 'Second' });
      const { upcoming } = await meetings.overview();
      expect(upcoming.map((n) => n.reason)).toEqual(['Second']);
      const [{ id }] = upcoming;

      await expect(meetings.removeAbsence(other, id)).rejects.toMatchObject({
        code: 'NOT_YOUR_NOTICE',
      });
      later(24 * 60);
      await expect(meetings.removeAbsence(me, id)).rejects.toMatchObject({ code: 'PAST_NOTICE' });
    });

    it('works over HTTP for members only', async () => {
      const { accessToken } = await h.signIn(founder);
      const send = (method, path) => {
        const agent = request(h.app);
        return agent[method](`/api/v1${path}`)
          .set('Origin', ORIGIN)
          .set('Authorization', `Bearer ${accessToken}`);
      };

      const started = await send('post', '/meetings').send({});
      expect(started.status).toBe(201);
      const ended = await send('post', `/meetings/${started.body.data.meeting.id}/end`).send({
        attendeeIds: [me],
      });
      expect(ended.status).toBe(200);
      const notice = await send('post', '/absences').send({ day: '2030-07-01', reason: 'Away' });
      expect(notice.status).toBe(200);
      expect((await send('post', '/absences').send({ day: TODAY, reason: ' ' })).status).toBe(400);
      expect((await send('get', '/meetings')).body.data.total).toBe(1);
      expect((await send('get', '/meetings/overview')).status).toBe(200);
      expect((await request(h.app).get('/api/v1/meetings')).status).toBe(401);
    });
  });

  describe('deadlines', () => {
    const refused = { errors: [expect.objectContaining({ field: 'body.dueDate' })] };

    it('extends a task deadline and keeps the reason', async () => {
      const { id } = await task({ dueDate: '2030-06-10', assigneeIds: [other] }, me);
      const first = { dueDate: '2030-06-20', note: 'Waiting on the client' };
      await h.work.tasks.extend(me, id, first);
      const after = await h.work.tasks.extend(me, id, { dueDate: '2030-06-25', note: 'Again' });

      expect(after.dueDate).toBe('2030-06-25');
      expect(after.extensionCount).toBe(2);
      expect(after.extensions.map((e) => [e.from, e.to, e.note, e.by.username])).toEqual([
        ['2030-06-20', '2030-06-25', 'Again', 'founder'],
        ['2030-06-10', '2030-06-20', 'Waiting on the client', 'founder'],
      ]);
    });

    it('needs a teammate to extend the deadline on your own task', async () => {
      const { id } = await task({ dueDate: '2030-06-10', assigneeIds: [other] }, me);
      const change = { dueDate: '2030-06-20', note: 'More time' };

      await expect(h.work.tasks.extend(other, id, change)).rejects.toMatchObject({
        code: 'OWN_DEADLINE',
      });
      const after = await h.work.tasks.extend(me, id, change);
      expect(after.dueDate).toBe('2030-06-20');
    });

    it('will not move a task deadline later without a reason', async () => {
      const { id } = await task({ dueDate: '2030-06-10' }, me);
      for (const dueDate of ['2030-06-11', null]) {
        await expect(h.work.tasks.update(me, id, { dueDate })).rejects.toMatchObject(refused);
      }
      const earlier = await h.work.tasks.update(me, id, { dueDate: '2030-06-05' });
      expect(earlier.dueDate).toBe('2030-06-05');
      await expect(
        h.work.tasks.extend(me, id, { dueDate: '2030-06-05', note: 'Same' }),
      ).rejects.toMatchObject(refused);
    });

    it('cannot extend a finished task or one with no deadline', async () => {
      const done = await task({ dueDate: '2030-06-10', status: 'COMPLETED' }, me);
      const open = await task({}, me);
      const change = { dueDate: '2030-07-01', note: 'Late' };
      await expect(h.work.tasks.extend(me, done.id, change)).rejects.toMatchObject({
        code: 'TASK_CLOSED',
      });
      await expect(h.work.tasks.extend(me, open.id, change)).rejects.toMatchObject(refused);
    });

    it('does the same for a project', async () => {
      const { id } = await project({ dueDate: '2030-06-10' }, me);
      await expect(h.work.projects.update(me, id, { dueDate: '2030-08-01' })).rejects.toMatchObject(
        refused,
      );

      const after = await h.work.projects.extend(other, id, {
        dueDate: '2030-07-01',
        note: 'Scope grew',
      });
      expect(after.dueDate).toBe('2030-07-01');
      expect((await h.work.projects.get(id)).extensions).toEqual([
        expect.objectContaining({ from: '2030-06-10', to: '2030-07-01', note: 'Scope grew' }),
      ]);
    });

    it('needs a note over HTTP', async () => {
      const { id } = await task({ dueDate: '2030-06-10' }, me);
      const { accessToken } = await h.signIn(founder);
      const send = (body) =>
        request(h.app)
          .post(`/api/v1/tasks/${id}/extend`)
          .set('Origin', ORIGIN)
          .set('Authorization', `Bearer ${accessToken}`)
          .send(body);

      expect((await send({ dueDate: '2030-06-20', note: '  ' })).status).toBe(400);
      expect((await send({ dueDate: '2030-06-20' })).status).toBe(400);
      expect((await send({ dueDate: '2030-06-20', note: 'Client asked' })).status).toBe(200);
    });
  });

  describe('HTTP wiring', () => {
    let token;
    const call = (method, path) => {
      const agent = request(h.app);
      return agent[method](`/api/v1${path}`)
        .set('Origin', ORIGIN)
        .set('Authorization', `Bearer ${token}`);
    };

    beforeEach(async () => {
      token = (await h.signIn(founder)).accessToken;
    });

    it('creates and changes a project and task end to end', async () => {
      const created = await call('post', '/projects').send({ name: 'Site' });
      expect(created.status).toBe(201);
      const projectId = created.body.data.project.id;

      const added = await call('post', '/tasks').send({ title: 'Copy', projectId });
      expect(added.status).toBe(201);
      const taskId = added.body.data.task.id;

      const patched = await call('patch', `/tasks/${taskId}`).send({ status: 'IN_PROGRESS' });
      // A partial update must leave every other field alone.
      expect(patched.body.data.task).toMatchObject({ status: 'IN_PROGRESS', title: 'Copy' });

      const renamed = await call('patch', `/projects/${projectId}`).send({ name: 'Site 2' });
      expect(renamed.body.data.project).toMatchObject({ name: 'Site 2', status: 'ACTIVE' });

      for (const path of [
        `/projects/${projectId}`,
        `/projects/${projectId}/activity`,
        `/tasks/${taskId}`,
        '/tasks?scope=mine&state=open&today=2030-01-01',
        '/projects?sort=priority',
        '/dashboard?today=2030-01-01',
      ]) {
        const res = await call('get', path);
        expect([path, res.status]).toEqual([path, 200]);
        expect(res.headers['cache-control']).toBe('no-store');
      }
    });

    it('serves the KPI report to members only', async () => {
      const good = await call('get', '/kpi?period=all');
      expect(good.status).toBe(200);
      expect(good.body.data).toMatchObject({ period: 'all', from: null, team: { rate: null } });
      expect((await request(h.app).get('/api/v1/kpi')).status).toBe(401);
    });

    it('uploads and downloads a file, and deletes', async () => {
      const added = await call('post', '/tasks').send({ title: 'Copy', checklist: ['a'] });
      const taskId = added.body.data.task.id;
      const upload = (name, data) =>
        call('post', `/tasks/${taskId}/attachments?name=${encodeURIComponent(name)}`)
          .set('Content-Type', 'application/octet-stream')
          .send(data);

      const stored = await upload('Plan à jour.txt', Buffer.from('hello'));
      expect(stored.status).toBe(201);
      const [file] = stored.body.data.task.attachments;

      const download = await call('get', `/tasks/${taskId}/attachments/${file.id}`);
      expect(download.status).toBe(200);
      expect(download.headers['content-disposition']).toContain('attachment');
      expect(download.headers['x-content-type-options']).toBe('nosniff');
      expect(download.text).toBe('hello');

      expect((await upload('big.txt', Buffer.alloc(10 * 1024 * 1024 + 1, 65))).status).toBe(413);
      expect((await upload('../x.txt', Buffer.from('x'))).status).toBe(400);
      const anonymous = await request(h.app).get(`/api/v1/tasks/${taskId}/attachments/${file.id}`);
      expect(anonymous.status).toBe(401);

      const project = await call('post', '/projects').send({ name: 'Temp' });
      expect((await call('delete', `/projects/${project.body.data.project.id}`)).status).toBe(200);
      expect((await call('delete', `/tasks/${taskId}`)).status).toBe(200);
      expect((await call('get', `/tasks/${taskId}`)).status).toBe(404);
    });

    it('rejects unknown fields, bad dates and empty updates', async () => {
      for (const [method, path, body] of [
        ['post', '/tasks', { title: 'x', createdById: UNKNOWN }],
        ['post', '/tasks', { title: 'x', dueDate: '2030-02-30' }],
        ['post', '/projects', { name: '   ' }],
        ['patch', `/tasks/${UNKNOWN}`, {}],
      ]) {
        const res = await call(method, path).send(body);
        expect([path, res.status]).toEqual([path, 400]);
      }
    });

    it('requires a token and the application origin', async () => {
      for (const path of ['/projects', '/tasks', '/dashboard']) {
        expect((await request(h.app).get(`/api/v1${path}`)).status).toBe(401);
      }
      const res = await call('post', '/tasks')
        .set('Origin', 'https://evil.test')
        .send({ title: 'x' });
      expect(res.status).toBe(403);
    });
  });
});
