// Projects, tasks and the dashboard. All calls require a signed-in member.
import { query } from './query';
import { authDownload, authFetch } from './session';

const get = (path, params) => authFetch(`${path}${query(params)}`);
const send = (method, path, body = {}) => authFetch(path, { method, body });

export const getMeetingOverview = () => get('/meetings/overview');
export const listMeetings = (params) => get('/meetings', params);
export const startMeeting = () => send('POST', '/meetings');
export const endMeeting = (id, body) => send('POST', `/meetings/${id}/end`, body);
export const updateMeeting = (id, body) => send('PATCH', `/meetings/${id}`, body);
export const deleteMeeting = (id) => send('DELETE', `/meetings/${id}`);
export const saveAbsence = (body) => send('POST', '/absences', body);
export const removeAbsence = (id) => send('DELETE', `/absences/${id}`);

export const getCheckins = (params) => get('/checkins', params);
export const sendHeartbeat = () => send('POST', '/checkins/heartbeat');
export const getKpi = (params) => get('/kpi', params);
export const getDashboard = (params) => get('/dashboard', params);

export const listProjects = (params) => get('/projects', params);
export const getProject = async (id) => (await get(`/projects/${id}`)).project;
export const createProject = async (body) => (await send('POST', '/projects', body)).project;
export const updateProject = async (id, body) =>
  (await send('PATCH', `/projects/${id}`, body)).project;
export const setProjectArchived = async (id, archived) =>
  (await send('POST', `/projects/${id}/${archived ? 'archive' : 'restore'}`)).project;
export const projectActivity = (id, params) => get(`/projects/${id}/activity`, params);

export const extendProject = async (id, body) =>
  (await send('POST', `/projects/${id}/extend`, body)).project;

export const deleteProject = (id) => send('DELETE', `/projects/${id}`);

export const listTasks = (params) => get('/tasks', params);
export const getTask = async (id) => (await get(`/tasks/${id}`)).task;
export const createTask = async (body) => (await send('POST', '/tasks', body)).task;
export const updateTask = async (id, body) => (await send('PATCH', `/tasks/${id}`, body)).task;
export const setTaskArchived = async (id, archived) =>
  (await send('POST', `/tasks/${id}/${archived ? 'archive' : 'restore'}`)).task;

export const extendTask = async (id, body) =>
  (await send('POST', `/tasks/${id}/extend`, body)).task;

export const deleteTask = (id) => send('DELETE', `/tasks/${id}`);

export const uploadFile = async (id, file) =>
  (await send('POST', `/tasks/${id}/attachments${query({ name: file.name })}`, file)).task;
export const downloadFile = (id, fileId) => authDownload(`/tasks/${id}/attachments/${fileId}`);
export const removeFile = async (id, fileId) =>
  (await send('DELETE', `/tasks/${id}/attachments/${fileId}`)).task;

export const addChecklistItem = async (id, title) =>
  (await send('POST', `/tasks/${id}/checklist`, { title })).task;
export const updateChecklistItem = async (id, itemId, body) =>
  (await send('PATCH', `/tasks/${id}/checklist/${itemId}`, body)).task;
export const removeChecklistItem = async (id, itemId) =>
  (await send('DELETE', `/tasks/${id}/checklist/${itemId}`)).task;

export const addComment = async (id, body) =>
  (await send('POST', `/tasks/${id}/comments`, { body })).task;
export const removeComment = async (id, commentId) =>
  (await send('DELETE', `/tasks/${id}/comments/${commentId}`)).task;
