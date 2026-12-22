const list = (entries) => entries.map(([value, label, tone]) => ({ value, label, tone }));

export const TASK_STATUSES = list([
  ['PENDING', 'Pending', 'neutral'],
  ['IN_PROGRESS', 'In progress', 'accent'],
  ['IN_REVIEW', 'In review', 'violet'],
  ['COMPLETED', 'Completed', 'success'],
  ['ON_HOLD', 'On hold', 'warning'],
  ['CANCELLED', 'Cancelled', 'neutral'],
]);
export const PRIORITIES = list([
  ['LOW', 'Low', 'neutral'],
  ['MEDIUM', 'Medium', 'teal'],
  ['HIGH', 'High', 'warning'],
  ['URGENT', 'Urgent', 'danger'],
]);
export const PROJECT_STATUSES = list([
  ['PLANNING', 'Planning', 'violet'],
  ['ACTIVE', 'Active', 'accent'],
  ['ON_HOLD', 'On hold', 'warning'],
  ['COMPLETED', 'Completed', 'success'],
]);

export const find = (options, value) => options.find((option) => option.value === value);

export const isClosed = (task) => task.status === 'COMPLETED' || task.status === 'CANCELLED';
