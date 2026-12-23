// Tasks, their checklists and comments. A task the user may not see is reported
// as missing, so its existence is not revealed.
import { localDay, toDate, toDay } from '../../lib/dates.js';
import { inspectFile } from '../../lib/files.js';
import { checkEditedDueDate, checkExtension } from './deadlines.js';
import { AppError, ForbiddenError, NotFoundError, ValidationError } from '../../lib/errors.js';
import { workRepository as repo } from './work.repository.js';
import {
  activityViews,
  CLOSED,
  inLiveProject,
  mineOf,
  personView,
  taskView,
  visibleTo,
  extensionViews,
} from './work.views.js';

const HISTORY_LIMIT = 50;
const FILES_PER_TASK = 20;

const ORDER = {
  due: [{ dueDate: { sort: 'asc', nulls: 'last' } }, { priority: 'desc' }],
  priority: [{ priority: 'desc' }, { dueDate: { sort: 'asc', nulls: 'last' } }],
  updated: [{ updatedAt: 'desc' }],
  created: [{ createdAt: 'desc' }],
};

const archivedProject = () =>
  new AppError(409, 'PROJECT_ARCHIVED', 'Restore the project before changing its tasks');

function stateFilter(state, today) {
  if (state === 'archived') return { archivedAt: { not: null } };
  const live = { archivedAt: null };
  if (state === 'open') return { ...live, status: { notIn: CLOSED } };
  if (state === 'completed') return { ...live, status: 'COMPLETED' };
  if (state === 'overdue') {
    return { ...live, status: { notIn: CLOSED }, dueDate: { lt: toDate(today) } };
  }
  return live;
}

function searchFilter(search) {
  const number = /^#?(\d{1,9})$/.exec(search)?.[1];
  const title = { title: { contains: search, mode: 'insensitive' } };
  return number ? { OR: [title, { number: Number(number) }] } : title;
}

export function createTaskService({ db, clock = () => new Date() }) {
  const today = () => localDay(clock());

  async function findVisible(tx, userId, id) {
    const task = await repo.findTask(tx, { id, AND: [visibleTo(userId)] });
    if (!task) throw new NotFoundError('Task not found');
    return task;
  }

  /**
   * Loads a task for writing. The project is locked before the task, the same
   * order project changes use, so the two cannot deadlock.
   */
  async function lockForWrite(tx, userId, id) {
    const { projectId } = await findVisible(tx, userId, id);
    const project = projectId ? await repo.lockProject(tx, projectId) : null;
    if (project?.archivedAt) throw archivedProject();
    await repo.lockTask(tx, id);
    return { task: await findVisible(tx, userId, id), project };
  }

  async function detail(tx, userId, task) {
    const comments = await repo.listComments(tx, task.id);
    const history = await repo.listActivity(tx, {
      where: { taskId: task.id },
      take: HISTORY_LIMIT,
    });
    return {
      ...taskView(task),
      checklistItems: task.checklist,
      extensions: await extensionViews(tx, { taskId: task.id, action: 'task.deadline_extended' }),
      attachments: (await repo.listAttachments(tx, task.id)).map((file) => ({
        id: file.id,
        name: file.name,
        size: file.size,
        createdAt: file.createdAt,
        uploadedBy: personView(file.uploadedBy),
      })),
      comments: comments.map((comment) => ({
        id: comment.id,
        body: comment.body,
        createdAt: comment.createdAt,
        editedAt: comment.editedAt,
        author: personView(comment.author),
        mine: comment.authorId === userId,
      })),
      activity: await activityViews(tx, history),
    };
  }

  const reload = async (tx, userId, id) => detail(tx, userId, await repo.findTask(tx, { id }));

  const badAssignees = (message) => new ValidationError([{ field: 'body.assigneeIds', message }]);

  /**
   * Applies an assignment change. Only newly added people are checked, so a task
   * keeps whoever already had it. Nobody adds themselves, and on a project the
   * people added must be project members.
   */
  async function assign(tx, { actorId, taskId, project, current, next }) {
    const added = next.filter((userId) => !current.includes(userId));
    const removed = current.filter((userId) => !next.includes(userId));
    if (!added.length && !removed.length) return null;
    if (added.includes(actorId)) {
      throw badAssignees('You cannot assign yourself. A teammate has to do it.');
    }
    const members = project?.members.map((member) => member.userId);
    if (members && !added.every((userId) => members.includes(userId))) {
      throw badAssignees('Only people on this project can be assigned');
    }
    if ((await repo.countActiveUsers(tx, added)) !== added.length) {
      throw badAssignees('Choose active team members');
    }
    if (removed.length) await repo.removeAssignees(tx, taskId, removed);
    if (added.length) await repo.addAssignees(tx, taskId, added);
    return { added, removed };
  }

  async function setArchived(userId, id, archived) {
    return db.transaction(async (tx) => {
      const { task } = await lockForWrite(tx, userId, id);
      if (Boolean(task.archivedAt) !== archived) {
        await repo.updateTask(tx, id, { archivedAt: archived ? clock() : null });
        await repo.record(tx, {
          actorId: userId,
          projectId: task.projectId,
          taskId: id,
          action: archived ? 'task.archived' : 'task.restored',
        });
      }
      return reload(tx, userId, id);
    });
  }

  /** Runs a checklist or comment change on a task the user can write to. */
  const onTask = (userId, id, work) =>
    db.transaction(async (tx) => {
      const { task } = await lockForWrite(tx, userId, id);
      await work(tx, task);
      return reload(tx, userId, id);
    });

  async function ownComment(tx, userId, taskId, commentId) {
    const comment = await repo.findComment(tx, taskId, commentId);
    if (!comment) throw new NotFoundError('Comment not found');
    if (comment.authorId !== userId) {
      throw new ForbiddenError('You can only change your own comments', 'NOT_YOUR_COMMENT');
    }
  }

  async function checklistItem(tx, taskId, itemId) {
    if (!(await repo.findChecklistItem(tx, taskId, itemId))) {
      throw new NotFoundError('Checklist item not found');
    }
  }

  return {
    list(userId, query) {
      const { page, pageSize, search, scope, state, projectId, assigneeId, status, priority } =
        query;
      const filters = [visibleTo(userId), stateFilter(state, query.today ?? today())];
      if (scope === 'mine') filters.push(mineOf(userId));
      if (scope === 'created') filters.push({ createdById: userId });
      if (projectId) filters.push({ projectId: projectId === 'none' ? null : projectId });
      // Across projects, archived ones stay out of the way.
      else filters.push(inLiveProject);
      if (assigneeId) filters.push({ assignees: { some: { userId: assigneeId } } });
      if (status) filters.push({ status });
      if (priority) filters.push({ priority });
      if (search) filters.push(searchFilter(search));
      const where = { AND: filters };

      return db.transaction(async (tx) => {
        const tasks = await repo.listTasks(tx, {
          where,
          orderBy: [...ORDER[query.sort], { number: 'asc' }],
          skip: (page - 1) * pageSize,
          take: pageSize,
        });
        const total = await repo.countTasks(tx, where);
        return { items: tasks.map(taskView), page, pageSize, total };
      });
    },

    get(userId, id) {
      return db.transaction(async (tx) => detail(tx, userId, await findVisible(tx, userId, id)));
    },

    create(userId, { assigneeIds, projectId, dueDate, checklist = [], ...data }) {
      return db.transaction(async (tx) => {
        const project = projectId ? await repo.lockProject(tx, projectId) : null;
        if (projectId) {
          if (!project) {
            throw new ValidationError([{ field: 'body.projectId', message: 'Project not found' }]);
          }
          if (project.archivedAt) throw archivedProject();
        }
        const task = await repo.createTask(tx, {
          ...data,
          projectId,
          dueDate: toDate(dueDate),
          completedAt: data.status === 'COMPLETED' ? clock() : null,
          createdById: userId,
        });
        if (checklist.length) {
          // A millisecond apart, so the items keep the order they were typed in.
          const now = clock().getTime();
          await repo.createChecklistItems(
            tx,
            checklist.map((title, index) => ({
              taskId: task.id,
              title,
              createdAt: new Date(now + index),
            })),
          );
        }
        const history = { actorId: userId, projectId, taskId: task.id };
        await repo.record(tx, { ...history, action: 'task.created' });
        const change = await assign(tx, {
          actorId: userId,
          taskId: task.id,
          project,
          current: [],
          next: assigneeIds,
        });
        if (change) await repo.record(tx, { ...history, action: 'task.assigned', detail: change });
        return reload(tx, userId, task.id);
      });
    },

    update(userId, id, { assigneeIds, dueDate, status, ...data }) {
      return db.transaction(async (tx) => {
        const { task, project } = await lockForWrite(tx, userId, id);
        const history = { actorId: userId, projectId: task.projectId, taskId: id };
        const changes = { ...data };
        checkEditedDueDate(task.dueDate, dueDate);
        if (dueDate !== undefined) changes.dueDate = toDate(dueDate);

        if (status && status !== task.status) {
          changes.status = status;
          // Reopening clears the timestamp; the history keeps the earlier completion.
          changes.completedAt = status === 'COMPLETED' ? clock() : null;
          const action =
            status === 'COMPLETED'
              ? 'task.completed'
              : task.status === 'COMPLETED'
                ? 'task.reopened'
                : 'task.status_changed';
          await repo.record(tx, { ...history, action, detail: { from: task.status, to: status } });
        }

        const edited =
          (data.title !== undefined && data.title !== task.title) ||
          (data.description !== undefined && data.description !== task.description) ||
          (data.priority !== undefined && data.priority !== task.priority) ||
          (dueDate !== undefined && dueDate !== toDay(task.dueDate));
        if (edited) await repo.record(tx, { ...history, action: 'task.updated' });

        if (assigneeIds) {
          const change = await assign(tx, {
            actorId: userId,
            taskId: id,
            project,
            current: task.assignees.map((assignee) => assignee.userId),
            next: assigneeIds,
          });
          if (change) {
            await repo.record(tx, { ...history, action: 'task.assigned', detail: change });
          }
        }

        await repo.updateTask(tx, id, { ...changes, updatedAt: clock() });
        // Reload without the visibility filter: someone may have just unassigned
        // themselves from a personal task.
        return reload(tx, userId, id);
      });
    },

    archive: (userId, id) => setArchived(userId, id, true),
    restore: (userId, id) => setArchived(userId, id, false),

    /** Permanent. Its checklist, comments, files and history go with it. */
    remove(userId, id, meta) {
      return db.transaction(async (tx) => {
        const { task } = await lockForWrite(tx, userId, id);
        await repo.audit(tx, {
          actorId: userId,
          action: 'task.deleted',
          targetType: 'task',
          targetId: id,
          metadata: { number: task.number, title: task.title },
          meta,
        });
        await repo.deleteTask(tx, id);
      });
    },

    addFile(userId, id, { name, data }) {
      const contentType = inspectFile(name, data);
      return onTask(userId, id, async (tx, task) => {
        if ((await repo.countAttachments(tx, id)) >= FILES_PER_TASK) {
          throw new AppError(409, 'TOO_MANY_FILES', `A task can hold ${FILES_PER_TASK} files`);
        }
        await repo.createAttachment(tx, {
          taskId: id,
          name,
          contentType,
          size: data.length,
          uploadedById: userId,
          data,
        });
        await repo.record(tx, {
          actorId: userId,
          projectId: task.projectId,
          taskId: id,
          action: 'task.file_added',
          detail: { name },
        });
      });
    },

    getFile(userId, id, fileId) {
      return db.transaction(async (tx) => {
        await findVisible(tx, userId, id);
        const file = await repo.findAttachment(tx, id, fileId);
        if (!file) throw new NotFoundError('File not found');
        const { data } = await repo.findAttachmentContent(tx, fileId);
        return { name: file.name, contentType: file.contentType, data: Buffer.from(data) };
      });
    },

    removeFile: (userId, id, fileId) =>
      onTask(userId, id, async (tx, task) => {
        const file = await repo.findAttachment(tx, id, fileId);
        if (!file) throw new NotFoundError('File not found');
        await repo.deleteAttachment(tx, fileId);
        await repo.record(tx, {
          actorId: userId,
          projectId: task.projectId,
          taskId: id,
          action: 'task.file_removed',
          detail: { name: file.name },
        });
      }),

    /** Moves the deadline later and keeps the old date, the new one and the reason. */
    extend: (userId, id, { dueDate, note }) =>
      onTask(userId, id, async (tx, task) => {
        // Otherwise anyone could move their own deadline to avoid being late.
        if (task.assignees.some((assignee) => assignee.userId === userId)) {
          throw new ForbiddenError(
            'A teammate has to extend the deadline on your own task',
            'OWN_DEADLINE',
          );
        }
        if (CLOSED.includes(task.status)) {
          throw new AppError(409, 'TASK_CLOSED', 'Reopen the task before extending its deadline');
        }
        checkExtension(task.dueDate, dueDate);
        await repo.updateTask(tx, id, { dueDate: toDate(dueDate) });
        await repo.record(tx, {
          actorId: userId,
          projectId: task.projectId,
          taskId: id,
          action: 'task.deadline_extended',
          detail: { from: toDay(task.dueDate), to: dueDate, note },
        });
      }),

    addChecklistItem: (userId, id, { title }) =>
      onTask(userId, id, (tx) => repo.createChecklistItem(tx, { taskId: id, title })),

    updateChecklistItem: (userId, id, itemId, data) =>
      onTask(userId, id, async (tx) => {
        await checklistItem(tx, id, itemId);
        await repo.updateChecklistItem(tx, itemId, data);
      }),

    removeChecklistItem: (userId, id, itemId) =>
      onTask(userId, id, async (tx) => {
        await checklistItem(tx, id, itemId);
        await repo.deleteChecklistItem(tx, itemId);
      }),

    addComment: (userId, id, { body }) =>
      onTask(userId, id, async (tx, task) => {
        await repo.createComment(tx, { taskId: id, authorId: userId, body });
        await repo.record(tx, {
          actorId: userId,
          projectId: task.projectId,
          taskId: id,
          action: 'task.commented',
        });
      }),

    updateComment: (userId, id, commentId, { body }) =>
      onTask(userId, id, async (tx) => {
        await ownComment(tx, userId, id, commentId);
        await repo.updateComment(tx, commentId, { body, editedAt: clock() });
      }),

    removeComment: (userId, id, commentId) =>
      onTask(userId, id, async (tx) => {
        await ownComment(tx, userId, id, commentId);
        await repo.updateComment(tx, commentId, { deletedAt: clock() });
      }),
  };
}
