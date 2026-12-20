const dayMonth = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

/** Formats a `YYYY-MM-DD` calendar date without shifting it between timezones. */
export const formatDueDate = (date) => dayMonth.format(new Date(`${date}T00:00:00Z`));

/** Both dates are `YYYY-MM-DD`; finished work is never overdue. */
export const isOverdue = (task, today) =>
  Boolean(task.dueDate) && task.status !== 'completed' && task.dueDate < today;
