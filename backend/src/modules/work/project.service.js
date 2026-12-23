// Projects. Every team member has the same access to every project; membership
// records who is working on it.
import { toDate, toDay } from '../../lib/dates.js';
import { AppError, NotFoundError, ValidationError } from '../../lib/errors.js';
import { checkEditedDueDate, checkExtension } from './deadlines.js';
import { workRepository as repo } from './work.repository.js';
import { activityViews, extensionViews, openTask, projectViews } from './work.views.js';

const ORDER = {
  updated: [{ updatedAt: 'desc' }],
  due: [{ dueDate: { sort: 'asc', nulls: 'last' } }],
  name: [{ name: 'asc' }],
  priority: [{ priority: 'desc' }, { updatedAt: 'desc' }],
};

const badMembers = () =>
  new ValidationError([{ field: 'body.memberIds', message: 'Choose active team members' }]);

// Someone else has to put you on a project.
const selfAdded = () =>
  new ValidationError([
    { field: 'body.memberIds', message: 'You cannot add yourself. A teammate has to do it.' },
  ]);

function checkDates(startDate, dueDate) {
  if (startDate && dueDate && dueDate < startDate) {
    throw new ValidationError([
      { field: 'body.dueDate', message: 'The due date is before the start date' },
    ]);
  }
}

export function createProjectService({ db, clock = () => new Date() }) {
  async function lockExisting(tx, id) {
    const project = await repo.lockProject(tx, id);
    if (!project) throw new NotFoundError('Project not found');
    return project;
  }

  /** One project in full; the lists leave out its deadline history. */
  async function view(tx, id) {
    const project = await repo.findProject(tx, id);
    if (!project) throw new NotFoundError('Project not found');
    const [shown] = await projectViews(tx, [project]);
    const where = { projectId: id, action: 'project.deadline_extended' };
    return { ...shown, extensions: await extensionViews(tx, where) };
  }

  async function setArchived(actorId, id, archived) {
    return db.transaction(async (tx) => {
      const project = await lockExisting(tx, id);
      if (Boolean(project.archivedAt) !== archived) {
        await repo.updateProject(tx, id, { archivedAt: archived ? clock() : null });
        await repo.record(tx, {
          actorId,
          projectId: id,
          action: archived ? 'project.archived' : 'project.restored',
        });
      }
      return view(tx, id);
    });
  }

  return {
    list({ page, pageSize, search, status, archived, sort }) {
      const where = {
        archivedAt: archived === 'true' ? { not: null } : null,
        ...(status && { status }),
        ...(search && { name: { contains: search, mode: 'insensitive' } }),
      };
      return db.transaction(async (tx) => {
        const projects = await repo.listProjects(tx, {
          where,
          orderBy: [...ORDER[sort], { id: 'asc' }],
          skip: (page - 1) * pageSize,
          take: pageSize,
        });
        const total = await repo.countProjects(tx, where);
        return { items: await projectViews(tx, projects), page, pageSize, total };
      });
    },

    get(id) {
      return db.transaction((tx) => view(tx, id));
    },

    create(actorId, { memberIds, startDate, dueDate, ...data }) {
      checkDates(startDate, dueDate);
      return db.transaction(async (tx) => {
        if (memberIds.includes(actorId)) throw selfAdded();
        if ((await repo.countActiveUsers(tx, memberIds)) !== memberIds.length) throw badMembers();
        const project = await repo.createProject(tx, {
          ...data,
          startDate: toDate(startDate),
          dueDate: toDate(dueDate),
          createdById: actorId,
        });
        await repo.addProjectMembers(tx, project.id, memberIds);
        await repo.record(tx, { actorId, projectId: project.id, action: 'project.created' });
        return view(tx, project.id);
      });
    },

    update(actorId, id, { memberIds, startDate, dueDate, ...data }) {
      return db.transaction(async (tx) => {
        const project = await lockExisting(tx, id);
        checkDates(
          startDate === undefined ? toDay(project.startDate) : startDate,
          dueDate === undefined ? toDay(project.dueDate) : dueDate,
        );

        checkEditedDueDate(project.dueDate, dueDate);

        if (memberIds) {
          const current = project.members.map((member) => member.userId);
          const added = memberIds.filter((userId) => !current.includes(userId));
          const removed = current.filter((userId) => !memberIds.includes(userId));
          if (added.includes(actorId)) throw selfAdded();
          if ((await repo.countActiveUsers(tx, added)) !== added.length) throw badMembers();
          if (removed.length) {
            const busy = await repo.countTasks(tx, {
              ...openTask,
              projectId: id,
              assignees: { some: { userId: { in: removed } } },
            });
            if (busy) {
              const message = 'Reassign their open tasks in this project before removing them';
              throw new AppError(409, 'MEMBER_HAS_TASKS', message, [
                { field: 'body.memberIds', message },
              ]);
            }
            await repo.removeProjectMembers(tx, id, removed);
          }
          await repo.addProjectMembers(tx, id, added);
        }

        await repo.updateProject(tx, id, {
          ...data,
          ...(startDate !== undefined && { startDate: toDate(startDate) }),
          ...(dueDate !== undefined && { dueDate: toDate(dueDate) }),
          updatedAt: clock(),
        });
        await repo.record(tx, { actorId, projectId: id, action: 'project.updated' });
        return view(tx, id);
      });
    },

    extend(actorId, id, { dueDate, note }) {
      return db.transaction(async (tx) => {
        const project = await lockExisting(tx, id);
        if (project.archivedAt) {
          throw new AppError(409, 'PROJECT_ARCHIVED', 'Restore the project before changing it');
        }
        if (project.status === 'COMPLETED') {
          throw new AppError(409, 'PROJECT_CLOSED', 'This project is already completed');
        }
        checkExtension(project.dueDate, dueDate);
        await repo.updateProject(tx, id, { dueDate: toDate(dueDate), updatedAt: clock() });
        await repo.record(tx, {
          actorId,
          projectId: id,
          action: 'project.deadline_extended',
          detail: { from: toDay(project.dueDate), to: dueDate, note },
        });
        return view(tx, id);
      });
    },

    /** Permanent. Its tasks, files and history go with it. */
    remove(actorId, id, meta) {
      return db.transaction(async (tx) => {
        // The lock also stops a task being completed while this runs.
        const project = await lockExisting(tx, id);
        // Archived tasks count too.
        if (await repo.countTasks(tx, { projectId: id, status: 'COMPLETED' })) {
          throw new AppError(
            409,
            'PROJECT_HAS_COMPLETED_TASKS',
            'This project has completed tasks, so it cannot be deleted. Archive it instead.',
          );
        }
        await repo.audit(tx, {
          actorId,
          action: 'project.deleted',
          targetType: 'project',
          targetId: id,
          metadata: { name: project.name },
          meta,
        });
        await repo.deleteProject(tx, id);
      });
    },

    archive: (actorId, id) => setArchived(actorId, id, true),
    restore: (actorId, id) => setArchived(actorId, id, false),

    activity(id, { page, pageSize }) {
      return db.transaction(async (tx) => {
        if (!(await repo.findProject(tx, id))) throw new NotFoundError('Project not found');
        // A project's history only ever concerns project tasks, which everyone sees.
        const where = { projectId: id };
        const entries = await repo.listActivity(tx, {
          where,
          skip: (page - 1) * pageSize,
          take: pageSize,
        });
        const total = await repo.countActivity(tx, where);
        return { items: await activityViews(tx, entries), page, pageSize, total };
      });
    },
  };
}
