import { z } from 'zod';

export const PROJECT_STATUSES = ['PLANNING', 'ACTIVE', 'ON_HOLD', 'COMPLETED'];
export const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];
export const TASK_STATUSES = [
  'PENDING',
  'IN_PROGRESS',
  'IN_REVIEW',
  'COMPLETED',
  'ON_HOLD',
  'CANCELLED',
];

// Line breaks and tabs are allowed; other control characters (NUL above all) are not.
const printable = (value) =>
  [...value].every((char) => char >= ' ' || char === '\n' || char === '\r' || char === '\t');
const text = (max) =>
  z
    .string()
    .max(max, `Use at most ${max} characters`)
    .refine(printable, 'Must not contain control characters');
const line = text(200)
  .trim()
  .min(1, 'Required')
  .regex(/^[^\r\n\t]*$/, 'Must be a single line');
const fileName = line.refine((value) => !/[/\\]/.test(value), 'Must be a file name, not a path');
const day = z.iso.date().nullable();
const ids = z
  .array(z.guid())
  .max(100)
  .transform((values) => [...new Set(values)]);

const projectFields = {
  name: line,
  description: text(20_000).trim(),
  status: z.enum(PROJECT_STATUSES),
  priority: z.enum(PRIORITIES),
  startDate: day,
  dueDate: day,
  memberIds: ids,
};
const taskFields = {
  title: line,
  description: text(20_000).trim(),
  status: z.enum(TASK_STATUSES),
  priority: z.enum(PRIORITIES),
  dueDate: day,
  assigneeIds: ids,
};

const attendance = { attendeeIds: ids, notes: text(5_000).trim().default('') };

// Updates carry only what changes, so they must not apply any defaults.
const patch = (fields) =>
  z
    .strictObject(
      Object.fromEntries(Object.entries(fields).map(([name, schema]) => [name, schema.optional()])),
    )
    .refine((value) => Object.keys(value).length > 0, 'Nothing to change');

const paging = {
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
};
const search = z.string().trim().max(100).optional();
const today = z.iso.date().optional();

const id = z.guid();
const byId = z.strictObject({ id });
const child = z.strictObject({ id, childId: id });
const nothing = z.strictObject({});

export const schemas = {
  id: { params: byId },
  action: { params: byId, body: nothing },
  child: { params: child, body: nothing },

  listProjects: {
    query: z.strictObject({
      ...paging,
      search,
      status: z.enum(PROJECT_STATUSES).optional(),
      archived: z.enum(['true', 'false']).default('false'),
      sort: z.enum(['updated', 'due', 'name', 'priority']).default('updated'),
    }),
  },
  createProject: {
    body: z.strictObject({
      name: projectFields.name,
      description: projectFields.description.default(''),
      status: projectFields.status.default('ACTIVE'),
      priority: projectFields.priority.default('MEDIUM'),
      startDate: day.default(null),
      dueDate: day.default(null),
      memberIds: ids.default([]),
    }),
  },
  updateProject: { params: byId, body: patch(projectFields) },
  projectActivity: { params: byId, query: z.strictObject(paging) },

  listTasks: {
    query: z.strictObject({
      ...paging,
      search,
      today,
      scope: z.enum(['all', 'mine', 'created']).default('all'),
      state: z.enum(['all', 'open', 'overdue', 'completed', 'archived']).default('all'),
      projectId: z.union([z.literal('none'), id]).optional(),
      assigneeId: id.optional(),
      status: z.enum(TASK_STATUSES).optional(),
      priority: z.enum(PRIORITIES).optional(),
      sort: z.enum(['due', 'priority', 'updated', 'created']).default('due'),
    }),
  },
  createTask: {
    body: z.strictObject({
      title: taskFields.title,
      description: taskFields.description.default(''),
      projectId: id.nullable().default(null),
      status: taskFields.status.default('PENDING'),
      priority: taskFields.priority.default('MEDIUM'),
      dueDate: day.default(null),
      assigneeIds: ids.default([]),
      checklist: z.array(line).max(50).default([]),
    }),
  },
  updateTask: { params: byId, body: patch(taskFields) },

  addChecklistItem: { params: byId, body: z.strictObject({ title: line }) },
  updateChecklistItem: { params: child, body: patch({ title: line, done: z.boolean() }) },
  addComment: { params: byId, body: z.strictObject({ body: text(5000).trim().min(1) }) },
  updateComment: { params: child, body: z.strictObject({ body: text(5000).trim().min(1) }) },

  file: { params: child },
  // The body is the file itself; only its name travels in the address.
  addFile: { params: byId, query: z.strictObject({ name: fileName }) },

  kpi: {
    query: z.strictObject({
      today,
      period: z.enum(['month', 'last_month', 'last_90_days', 'all']).default('month'),
    }),
  },
  extendDeadline: {
    params: byId,
    body: z.strictObject({ dueDate: z.iso.date(), note: text(500).trim().min(1) }),
  },
  meetingHistory: { query: z.strictObject(paging) },
  endMeeting: { params: byId, body: z.strictObject(attendance) },
  updateMeeting: { params: byId, body: z.strictObject(attendance) },
  saveAbsence: { body: z.strictObject({ day: z.iso.date(), reason: line }) },
  checkins: {
    query: z.strictObject({ period: z.enum(['today', 'week', 'month']).default('week') }),
  },
  // Nothing is sent: the server uses its own clock and the signed-in user.
  heartbeat: { body: z.strictObject({}) },
  dashboard: { query: z.strictObject({ today }) },
};
