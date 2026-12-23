import { raw, Router } from 'express';
import { sendSuccess } from '../../lib/apiResponse.js';
import { MAX_FILE_BYTES } from '../../lib/files.js';
import { authenticate } from '../../middleware/authenticate.js';
import { requireOrigin } from '../../middleware/csrf.js';
import { validate } from '../../middleware/validate.js';
import { schemas } from './work.validator.js';

/** Projects, tasks and the dashboard. Everything here requires an access token. */
export function workRoutes({ env, auth, work }) {
  const { projects, tasks, dashboard, kpi, checkins, meetings } = work;
  const router = Router();
  const signedIn = authenticate(auth);
  const origin = requireOrigin(env.FRONTEND_URL);

  router.use(
    ['/projects', '/tasks', '/dashboard', '/kpi', '/checkins', '/meetings', '/absences'],
    (req, res, next) => {
      res.setHeader('Cache-Control', 'no-store');
      next();
    },
  );

  // Each handler returns what the response is named after.
  const respond = (key, handler, status) => async (req, res) => {
    const { params = {}, query, body } = req.validated ?? {};
    const meta = {
      requestId: req.id,
      ipAddress: req.ip,
      userAgent: req.get('user-agent')?.slice(0, 500) ?? null,
    };
    const result = await handler({ userId: req.auth.userId, ...params, query, body, meta });
    sendSuccess(res, key ? { [key]: result } : result, undefined, status);
  };
  const read = (path, schema, key, handler) =>
    router.get(path, signedIn, validate(schema), respond(key, handler));
  const write = (method, path, schema, key, handler, status) =>
    router[method](path, origin, signedIn, validate(schema), respond(key, handler, status));

  read('/meetings', schemas.meetingHistory, null, (r) => meetings.history(r.query));
  read('/meetings/overview', schemas.dashboard, null, () => meetings.overview());
  write('post', '/meetings', schemas.heartbeat, 'meeting', (r) => meetings.start(r.userId), 201);
  write('post', '/meetings/:id/end', schemas.endMeeting, 'meeting', (r) =>
    meetings.end(r.userId, r.id, r.body),
  );
  write('patch', '/meetings/:id', schemas.updateMeeting, 'meeting', (r) =>
    meetings.update(r.userId, r.id, r.body),
  );
  write('delete', '/meetings/:id', schemas.action, null, (r) =>
    meetings.remove(r.userId, r.id, r.meta),
  );
  write('post', '/absences', schemas.saveAbsence, null, (r) =>
    meetings.saveAbsence(r.userId, r.body),
  );
  write('delete', '/absences/:id', schemas.action, null, (r) =>
    meetings.removeAbsence(r.userId, r.id),
  );
  read('/checkins', schemas.checkins, null, (r) => checkins.report(r.query));
  write('post', '/checkins/heartbeat', schemas.heartbeat, null, (r) =>
    checkins.heartbeat(r.userId),
  );
  read('/kpi', schemas.kpi, null, (r) => kpi.report(r.query));
  read('/dashboard', schemas.dashboard, null, (r) => dashboard.summary(r.userId, r.query));

  read('/projects', schemas.listProjects, null, (r) => projects.list(r.query));
  write(
    'post',
    '/projects',
    schemas.createProject,
    'project',
    (r) => projects.create(r.userId, r.body),
    201,
  );
  read('/projects/:id', schemas.id, 'project', (r) => projects.get(r.id));
  write('patch', '/projects/:id', schemas.updateProject, 'project', (r) =>
    projects.update(r.userId, r.id, r.body),
  );
  write('post', '/projects/:id/archive', schemas.action, 'project', (r) =>
    projects.archive(r.userId, r.id),
  );
  write('post', '/projects/:id/restore', schemas.action, 'project', (r) =>
    projects.restore(r.userId, r.id),
  );
  read('/projects/:id/activity', schemas.projectActivity, null, (r) =>
    projects.activity(r.id, r.query),
  );

  write('delete', '/projects/:id', schemas.action, null, (r) =>
    projects.remove(r.userId, r.id, r.meta),
  );

  write('post', '/projects/:id/extend', schemas.extendDeadline, 'project', (r) =>
    projects.extend(r.userId, r.id, r.body),
  );

  read('/tasks', schemas.listTasks, null, (r) => tasks.list(r.userId, r.query));
  write('post', '/tasks', schemas.createTask, 'task', (r) => tasks.create(r.userId, r.body), 201);
  read('/tasks/:id', schemas.id, 'task', (r) => tasks.get(r.userId, r.id));
  write('patch', '/tasks/:id', schemas.updateTask, 'task', (r) =>
    tasks.update(r.userId, r.id, r.body),
  );
  write('post', '/tasks/:id/archive', schemas.action, 'task', (r) => tasks.archive(r.userId, r.id));
  write('post', '/tasks/:id/restore', schemas.action, 'task', (r) => tasks.restore(r.userId, r.id));

  write('post', '/tasks/:id/extend', schemas.extendDeadline, 'task', (r) =>
    tasks.extend(r.userId, r.id, r.body),
  );
  write('delete', '/tasks/:id', schemas.action, null, (r) => tasks.remove(r.userId, r.id, r.meta));

  // The sign-in check runs before the file is read into memory.
  router.post(
    '/tasks/:id/attachments',
    origin,
    signedIn,
    validate(schemas.addFile),
    raw({ type: 'application/octet-stream', limit: MAX_FILE_BYTES }),
    async (req, res) => {
      const { params, query } = req.validated;
      const data = Buffer.isBuffer(req.body) ? req.body : null;
      const task = await tasks.addFile(req.auth.userId, params.id, { name: query.name, data });
      sendSuccess(res, { task }, 'File uploaded', 201);
    },
  );
  router.get(
    '/tasks/:id/attachments/:childId',
    signedIn,
    validate(schemas.file),
    async (req, res) => {
      const { id, childId } = req.validated.params;
      const file = await tasks.getFile(req.auth.userId, id, childId);
      // Always a download, never shown inside the site.
      res.attachment(file.name);
      res.setHeader('Content-Type', file.contentType);
      res.send(file.data);
    },
  );
  write('delete', '/tasks/:id/attachments/:childId', schemas.child, 'task', (r) =>
    tasks.removeFile(r.userId, r.id, r.childId),
  );

  write(
    'post',
    '/tasks/:id/checklist',
    schemas.addChecklistItem,
    'task',
    (r) => tasks.addChecklistItem(r.userId, r.id, r.body),
    201,
  );
  write('patch', '/tasks/:id/checklist/:childId', schemas.updateChecklistItem, 'task', (r) =>
    tasks.updateChecklistItem(r.userId, r.id, r.childId, r.body),
  );
  write('delete', '/tasks/:id/checklist/:childId', schemas.child, 'task', (r) =>
    tasks.removeChecklistItem(r.userId, r.id, r.childId),
  );

  write(
    'post',
    '/tasks/:id/comments',
    schemas.addComment,
    'task',
    (r) => tasks.addComment(r.userId, r.id, r.body),
    201,
  );
  write('patch', '/tasks/:id/comments/:childId', schemas.updateComment, 'task', (r) =>
    tasks.updateComment(r.userId, r.id, r.childId, r.body),
  );
  write('delete', '/tasks/:id/comments/:childId', schemas.child, 'task', (r) =>
    tasks.removeComment(r.userId, r.id, r.childId),
  );

  return router;
}
