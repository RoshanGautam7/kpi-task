import { Router } from 'express';
import { sendSuccess } from '../../lib/apiResponse.js';
import { authenticate } from '../../middleware/authenticate.js';
import { requireOrigin } from '../../middleware/csrf.js';
import { validate } from '../../middleware/validate.js';
import { schemas } from './work.validator.js';

/** Projects, tasks and the dashboard. Everything here requires an access token. */
export function workRoutes({ env, auth, work }) {
  const { projects, tasks, dashboard } = work;
  const router = Router();
  const signedIn = authenticate(auth);
  const origin = requireOrigin(env.FRONTEND_URL);

  router.use(['/projects', '/tasks', '/dashboard'], (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  // Each handler returns what the response is named after.
  const respond = (key, handler, status) => async (req, res) => {
    const { params = {}, query, body } = req.validated ?? {};
    const result = await handler({ userId: req.auth.userId, ...params, query, body });
    sendSuccess(res, key ? { [key]: result } : result, undefined, status);
  };
  const read = (path, schema, key, handler) =>
    router.get(path, signedIn, validate(schema), respond(key, handler));
  const write = (method, path, schema, key, handler, status) =>
    router[method](path, origin, signedIn, validate(schema), respond(key, handler, status));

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

  read('/tasks', schemas.listTasks, null, (r) => tasks.list(r.userId, r.query));
  write('post', '/tasks', schemas.createTask, 'task', (r) => tasks.create(r.userId, r.body), 201);
  read('/tasks/:id', schemas.id, 'task', (r) => tasks.get(r.userId, r.id));
  write('patch', '/tasks/:id', schemas.updateTask, 'task', (r) =>
    tasks.update(r.userId, r.id, r.body),
  );
  write('post', '/tasks/:id/archive', schemas.action, 'task', (r) => tasks.archive(r.userId, r.id));
  write('post', '/tasks/:id/restore', schemas.action, 'task', (r) => tasks.restore(r.userId, r.id));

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
