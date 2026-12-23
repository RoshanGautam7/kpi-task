import { Link } from 'react-router';
import { Avatar } from '@/components/ui/Avatar';
import { formatDateTime, formatDay } from '@/lib/dates';
import { find, TASK_STATUSES } from './constants';

const status = (value) => find(TASK_STATUSES, value)?.label ?? value;

/** The sentence after the person's name; `subject` is what was acted on. */
function describe({ action, detail }, subject) {
  switch (action) {
    case 'task.status_changed':
      return (
        <>
          moved {subject} from {status(detail.from)} to {status(detail.to)}
        </>
      );
    case 'task.assigned': {
      const parts = [];
      if (detail.added.length) parts.push(`assigned ${detail.added.join(', ')}`);
      if (detail.removed.length) parts.push(`unassigned ${detail.removed.join(', ')}`);
      return (
        <>
          {parts.join(' and ')} on {subject}
        </>
      );
    }
    case 'task.file_added':
      return (
        <>
          attached {detail.name} to {subject}
        </>
      );
    case 'task.file_removed':
      return (
        <>
          removed {detail.name} from {subject}
        </>
      );
    case 'task.commented':
      return <>commented on {subject}</>;
    case 'task.deadline_extended':
    case 'project.deadline_extended':
      return (
        <>
          extended the deadline of {subject} to {formatDay(detail.to)}: {detail.note}
        </>
      );
    case 'task.updated':
    case 'project.updated':
      return <>edited {subject}</>;
    default:
      // created, completed, reopened, archived and restored read as they are.
      return (
        <>
          {action.split('.')[1]} {subject}
        </>
      );
  }
}

/** `linkTasks` makes task names open the task; `within` omits names already on screen. */
export function ActivityList({ entries, linkTasks, within }) {
  if (!entries.length) return <p className="text-muted">No activity yet.</p>;

  return (
    <ul className="grid gap-3">
      {entries.map((entry) => {
        const isTask = entry.action.startsWith('task.');
        let subject;
        if (within === 'task') subject = 'this task';
        else if (isTask && !entry.task) subject = 'a task';
        else if (isTask) {
          const title = `“${entry.task.title}”`;
          // A link, unlike a button, wraps with the sentence around it.
          subject = linkTasks ? (
            <Link
              to={{ search: `?task=${entry.task.id}` }}
              className="hover:text-accent underline-offset-2 hover:underline"
            >
              {title}
            </Link>
          ) : (
            title
          );
        } else if (within === 'project') subject = 'this project';
        else subject = entry.project ? `the project ${entry.project.name}` : 'a project';

        return (
          <li key={entry.id} className="flex gap-3">
            <Avatar name={entry.actor.fullName} src={entry.actor.avatarUrl} className="size-7" />
            <div className="min-w-0">
              <p className="break-words">
                <span className="font-medium">{entry.actor.fullName}</span>{' '}
                {describe(entry, subject)}
              </p>
              <p className="text-muted text-xs">{formatDateTime(entry.createdAt)}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
