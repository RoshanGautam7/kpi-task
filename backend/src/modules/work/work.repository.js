// Queries for projects, tasks and their history. Every function takes the
// transaction it runs in; nothing here decides who may do what.
const person = {
  select: { id: true, fullName: true, username: true, avatarUrl: true, status: true },
};

const projectInclude = { members: { include: { user: person }, orderBy: { addedAt: 'asc' } } };

const taskInclude = {
  project: { select: { id: true, name: true, archivedAt: true } },
  _count: {
    select: {
      attachments: true,
      activities: { where: { action: 'task.deadline_extended' } },
    },
  },
  createdBy: person,
  assignees: { include: { user: person }, orderBy: { assignedAt: 'asc' } },
  checklist: { select: { id: true, title: true, done: true }, orderBy: { createdAt: 'asc' } },
};

const activityInclude = {
  actor: person,
  project: { select: { id: true, name: true } },
  task: { select: { id: true, number: true, title: true } },
};

export const workRepository = {
  countActiveUsers: (tx, ids) => tx.user.count({ where: { id: { in: ids }, status: 'ACTIVE' } }),
  findPeople: (tx, ids) => tx.user.findMany({ where: { id: { in: ids } }, ...person }),
  listActivePeople: (tx) =>
    tx.user.findMany({ where: { status: 'ACTIVE' }, orderBy: { fullName: 'asc' }, ...person }),

  // --- Projects --------------------------------------------------------------
  /** Serializes changes to a project's members and its tasks' assignments. */
  async lockProject(tx, id) {
    await tx.$queryRaw`SELECT 1 FROM projects WHERE id = ${id}::uuid FOR UPDATE`;
    return tx.project.findUnique({ where: { id }, include: projectInclude });
  },
  findProject: (tx, id) => tx.project.findUnique({ where: { id }, include: projectInclude }),
  listProjects: (tx, { where, orderBy, skip, take }) =>
    tx.project.findMany({ where, orderBy, skip, take, include: projectInclude }),
  countProjects: (tx, where) => tx.project.count({ where }),
  deleteProject: (tx, id) => tx.project.delete({ where: { id } }),
  completedByProject: (tx, projectIds) =>
    tx.task.groupBy({
      by: ['projectId'],
      where: { projectId: { in: projectIds }, status: 'COMPLETED' },
    }),
  createProject: (tx, data) => tx.project.create({ data }),
  updateProject: (tx, id, data) => tx.project.update({ where: { id }, data }),
  addProjectMembers: (tx, projectId, userIds) =>
    tx.projectMember.createMany({
      data: userIds.map((userId) => ({ projectId, userId })),
      skipDuplicates: true,
    }),
  removeProjectMembers: (tx, projectId, userIds) =>
    tx.projectMember.deleteMany({ where: { projectId, userId: { in: userIds } } }),
  taskCountsByProject: (tx, projectIds) =>
    tx.task.groupBy({
      by: ['projectId', 'status'],
      where: { projectId: { in: projectIds }, archivedAt: null },
      _count: { _all: true },
    }),

  // --- Tasks -----------------------------------------------------------------
  async lockTask(tx, id) {
    await tx.$queryRaw`SELECT 1 FROM tasks WHERE id = ${id}::uuid FOR UPDATE`;
  },
  findTask: (tx, where) => tx.task.findFirst({ where, include: taskInclude }),
  listTasks: (tx, { where, orderBy, skip, take }) =>
    tx.task.findMany({ where, orderBy, skip, take, include: taskInclude }),
  countTasks: (tx, where) => tx.task.count({ where }),
  deleteTask: (tx, id) => tx.task.delete({ where: { id } }),
  createTask: (tx, data) => tx.task.create({ data }),
  updateTask: (tx, id, data) => tx.task.update({ where: { id }, data }),
  addAssignees: (tx, taskId, userIds) =>
    tx.taskAssignee.createMany({ data: userIds.map((userId) => ({ taskId, userId })) }),
  removeAssignees: (tx, taskId, userIds) =>
    tx.taskAssignee.deleteMany({ where: { taskId, userId: { in: userIds } } }),
  assignmentCounts: (tx, taskWhere) =>
    tx.taskAssignee.groupBy({ by: ['userId'], where: { task: taskWhere }, _count: { _all: true } }),

  // --- Checklist and comments ------------------------------------------------
  findChecklistItem: (tx, taskId, id) => tx.checklistItem.findFirst({ where: { id, taskId } }),
  createChecklistItem: (tx, data) => tx.checklistItem.create({ data }),
  createChecklistItems: (tx, data) => tx.checklistItem.createMany({ data }),
  updateChecklistItem: (tx, id, data) => tx.checklistItem.update({ where: { id }, data }),
  deleteChecklistItem: (tx, id) => tx.checklistItem.delete({ where: { id } }),

  listComments: (tx, taskId) =>
    tx.comment.findMany({
      where: { taskId, deletedAt: null },
      orderBy: { createdAt: 'asc' },
      include: { author: person },
    }),
  findComment: (tx, taskId, id) => tx.comment.findFirst({ where: { id, taskId, deletedAt: null } }),
  createComment: (tx, data) => tx.comment.create({ data }),
  updateComment: (tx, id, data) => tx.comment.update({ where: { id }, data }),

  // --- Files -----------------------------------------------------------------
  countAttachments: (tx, taskId) => tx.attachment.count({ where: { taskId } }),
  listAttachments: (tx, taskId) =>
    tx.attachment.findMany({
      where: { taskId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      include: { uploadedBy: person },
    }),
  findAttachment: (tx, taskId, id) => tx.attachment.findFirst({ where: { id, taskId } }),
  findAttachmentContent: (tx, attachmentId) =>
    tx.attachmentContent.findUnique({ where: { attachmentId } }),
  createAttachment: (tx, { data: bytes, ...file }) =>
    tx.attachment.create({ data: { ...file, content: { create: { data: bytes } } } }),
  deleteAttachment: (tx, id) => tx.attachment.delete({ where: { id } }),

  /** The account audit trail outlives what was deleted. */
  audit: (tx, { actorId, action, targetType, targetId, metadata, meta = {} }) =>
    tx.auditLog.create({
      data: {
        actorUserId: actorId,
        action,
        targetType,
        targetId,
        metadata,
        requestId: meta.requestId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
    }),

  // --- Check-ins -------------------------------------------------------------
  /** One statement, so signals from two tabs at once cannot count time twice. */
  recordActivity: (tx, { userId, day, now, maxGapSeconds }) => tx.$executeRaw`
    INSERT INTO user_activity_days AS d (user_id, day, first_seen_at, last_seen_at)
    VALUES (${userId}::uuid, ${day}::date, ${now}, ${now})
    ON CONFLICT (user_id, day) DO UPDATE SET
      active_seconds = d.active_seconds + CASE
        WHEN EXCLUDED.last_seen_at > d.last_seen_at
          AND EXCLUDED.last_seen_at - d.last_seen_at <= make_interval(secs => ${maxGapSeconds}::int)
        THEN round(extract(epoch FROM EXCLUDED.last_seen_at - d.last_seen_at))::int
        ELSE 0
      END,
      last_seen_at = GREATEST(d.last_seen_at, EXCLUDED.last_seen_at)`,
  listCheckinPeople: (tx) =>
    tx.user.findMany({
      where: { status: 'ACTIVE' },
      orderBy: { fullName: 'asc' },
      select: { ...person.select, lastLoginAt: true },
    }),
  listActivityDays: (tx, from, to) =>
    tx.userActivityDay.findMany({
      where: { day: { gte: from, lte: to } },
      orderBy: { day: 'desc' },
    }),
  lastSeenByUser: (tx) =>
    tx.userActivityDay.groupBy({ by: ['userId'], _max: { lastSeenAt: true } }),

  // --- History ---------------------------------------------------------------
  record: (tx, data) => tx.activity.create({ data }),
  listActivity: (tx, { where, skip = 0, take }) =>
    tx.activity.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip,
      take,
      include: activityInclude,
    }),
  countActivity: (tx, where) => tx.activity.count({ where }),
};
