// Counts and lists for the landing page. Every figure is a plain count of tasks;
// nothing is scored or ranked.
import { addDays, localDay, toDate } from '../../lib/dates.js';
import { workRepository as repo } from './work.repository.js';
import {
  activityViews,
  inLiveProject,
  mineOf,
  openTask,
  personView,
  projectViews,
  taskView,
  visibleTo,
} from './work.views.js';

const DUE_SOON_DAYS = 7;
const COMPLETED_WINDOW_DAYS = 30;
const LIST = 6;

export function createDashboardService({ db, clock = () => new Date() }) {
  return {
    summary(userId, { today = localDay(clock()) } = {}) {
      const since = clock();
      since.setUTCDate(since.getUTCDate() - COMPLETED_WINDOW_DAYS);
      const mine = [mineOf(userId), inLiveProject];
      const open = { ...openTask, AND: mine };
      const overdue = { lt: toDate(today) };
      const liveProject = { archivedAt: null, status: { not: 'COMPLETED' } };

      return db.transaction(async (tx) => {
        const counts = {
          open: await repo.countTasks(tx, open),
          overdue: await repo.countTasks(tx, { ...open, dueDate: overdue }),
          dueSoon: await repo.countTasks(tx, {
            ...open,
            dueDate: { gte: toDate(today), lte: toDate(addDays(today, DUE_SOON_DAYS)) },
          }),
          completed: await repo.countTasks(tx, {
            archivedAt: null,
            status: 'COMPLETED',
            completedAt: { gte: since },
            AND: mine,
          }),
          activeProjects: await repo.countProjects(tx, { archivedAt: null, status: 'ACTIVE' }),
        };
        const upcoming = await repo.listTasks(tx, {
          where: open,
          orderBy: [{ dueDate: { sort: 'asc', nulls: 'last' } }, { priority: 'desc' }],
          take: LIST,
        });
        const projects = await repo.listProjects(tx, {
          where: liveProject,
          orderBy: [{ dueDate: { sort: 'asc', nulls: 'last' } }, { updatedAt: 'desc' }],
          take: LIST,
        });

        // Workload covers project tasks only, so personal tasks are not even counted.
        const shared = { ...openTask, project: { archivedAt: null } };
        const loads = await repo.assignmentCounts(tx, shared);
        const late = await repo.assignmentCounts(tx, { ...shared, dueDate: overdue });
        const countOf = (rows, id) => rows.find((row) => row.userId === id)?._count._all ?? 0;
        const people = await repo.listActivePeople(tx);

        const activity = await repo.listActivity(tx, {
          where: { OR: [{ taskId: null }, { task: visibleTo(userId) }] },
          take: 10,
        });

        return {
          counts,
          upcoming: upcoming.map(taskView),
          projects: await projectViews(tx, projects),
          workload: people.map((user) => ({
            person: personView(user),
            open: countOf(loads, user.id),
            overdue: countOf(late, user.id),
          })),
          activity: await activityViews(tx, activity),
        };
      });
    },
  };
}
