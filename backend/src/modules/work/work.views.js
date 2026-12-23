// What the API returns, and the query filters shared by the work services.
import { toDay } from '../../lib/dates.js';
import { workRepository as repo } from './work.repository.js';

export const CLOSED = ['COMPLETED', 'CANCELLED'];
export const openTask = { status: { notIn: CLOSED }, archivedAt: null };

/** Project tasks are team-wide; a personal task belongs to its creator and assignees. */
export const visibleTo = (userId) => ({
  OR: [{ projectId: { not: null } }, { createdById: userId }, { assignees: { some: { userId } } }],
});

/** Assigned to the user, plus their own personal notes that nobody is assigned to. */
export const mineOf = (userId) => ({
  OR: [
    { assignees: { some: { userId } } },
    { projectId: null, createdById: userId, assignees: { none: {} } },
  ],
});

export const inLiveProject = { OR: [{ projectId: null }, { project: { archivedAt: null } }] };

/** The reasons a deadline moved, newest first. */
export async function extensionViews(tx, where) {
  const entries = await repo.listActivity(tx, { where });
  return entries.map((entry) => ({
    id: entry.id,
    from: entry.detail.from,
    to: entry.detail.to,
    note: entry.detail.note,
    by: personView(entry.actor),
    createdAt: entry.createdAt,
  }));
}

export const personView = (user) => ({
  id: user.id,
  fullName: user.fullName,
  username: user.username,
  avatarUrl: user.avatarUrl,
  active: user.status === 'ACTIVE',
});

export function progressOf(counts) {
  const total = Object.entries(counts).reduce(
    (sum, [status, count]) => (status === 'CANCELLED' ? sum : sum + count),
    0,
  );
  const completed = counts.COMPLETED ?? 0;
  return { total, completed, percent: total ? Math.round((completed / total) * 100) : 0 };
}

/** Projects with their progress, counted in one grouped query. */
export async function projectViews(tx, projects) {
  const rows = projects.length
    ? await repo.taskCountsByProject(
        tx,
        projects.map((project) => project.id),
      )
    : [];
  const done = projects.length
    ? await repo.completedByProject(
        tx,
        projects.map((project) => project.id),
      )
    : [];
  return projects.map((project) => {
    const counts = Object.fromEntries(
      rows.filter((row) => row.projectId === project.id).map((r) => [r.status, r._count._all]),
    );
    return {
      id: project.id,
      name: project.name,
      description: project.description,
      status: project.status,
      priority: project.priority,
      startDate: toDay(project.startDate),
      dueDate: toDay(project.dueDate),
      archived: Boolean(project.archivedAt),
      // Work that was finished keeps its project from being deleted.
      deletable: !done.some((row) => row.projectId === project.id),
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
      members: project.members.map((member) => personView(member.user)),
      progress: progressOf(counts),
    };
  });
}

export const taskView = (task) => ({
  id: task.id,
  number: task.number,
  title: task.title,
  description: task.description,
  status: task.status,
  priority: task.priority,
  dueDate: toDay(task.dueDate),
  completedAt: task.completedAt,
  archived: Boolean(task.archivedAt),
  createdAt: task.createdAt,
  updatedAt: task.updatedAt,
  project: task.project && {
    id: task.project.id,
    name: task.project.name,
    archived: Boolean(task.project.archivedAt),
  },
  createdBy: personView(task.createdBy),
  assignees: task.assignees.map((assignee) => personView(assignee.user)),
  attachmentCount: task._count.attachments,
  extensionCount: task._count.activities,
  checklist: {
    total: task.checklist.length,
    done: task.checklist.filter((item) => item.done).length,
  },
});

/** Assignment history is stored as ids; names are looked up in one query. */
export async function activityViews(tx, entries) {
  const ids = entries.flatMap(({ detail }) => [
    ...(detail?.added ?? []),
    ...(detail?.removed ?? []),
  ]);
  const people = ids.length ? await repo.findPeople(tx, [...new Set(ids)]) : [];
  const names = new Map(people.map((user) => [user.id, user.fullName]));
  const named = (list) => list.map((id) => names.get(id) ?? 'someone');

  return entries.map((entry) => ({
    id: entry.id,
    action: entry.action,
    createdAt: entry.createdAt,
    actor: personView(entry.actor),
    project: entry.project,
    task: entry.task,
    detail: entry.detail?.added
      ? { added: named(entry.detail.added), removed: named(entry.detail.removed) }
      : entry.detail,
  }));
}
