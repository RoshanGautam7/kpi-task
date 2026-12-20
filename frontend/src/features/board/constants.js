// Order and names follow the specification; Cancelled is hidden from the board.
export const STATUSES = [
  { value: 'backlog', label: 'Backlog', dot: 'bg-line-strong' },
  { value: 'todo', label: 'To Do', dot: 'bg-violet' },
  { value: 'in_progress', label: 'In Progress', dot: 'bg-accent' },
  { value: 'in_review', label: 'In Review', dot: 'bg-warning' },
  { value: 'blocked', label: 'Blocked', dot: 'bg-danger' },
  { value: 'completed', label: 'Completed', dot: 'bg-success' },
];

export const PRIORITIES = [
  { value: 'urgent', label: 'Urgent', tone: 'text-danger', dot: 'bg-danger' },
  { value: 'high', label: 'High', tone: 'text-warning', dot: 'bg-warning' },
  { value: 'medium', label: 'Medium', tone: 'text-accent', dot: 'bg-accent' },
  { value: 'low', label: 'Low', tone: 'text-muted', dot: 'bg-line-strong' },
];

/** `value` is the task field that decides the column. */
export const GROUPINGS = [
  { value: 'status', label: 'Status', columns: STATUSES },
  { value: 'priority', label: 'Priority', columns: PRIORITIES },
];

export const CARD_FIELDS = [
  { value: 'labels', label: 'Labels' },
  { value: 'description', label: 'Description' },
  { value: 'progress', label: 'Progress' },
  { value: 'assignees', label: 'Assignees' },
  { value: 'due', label: 'Due date' },
];
