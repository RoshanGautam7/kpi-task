import { CalendarDays, Flag } from 'lucide-react';
import { AvatarGroup } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { cn } from '@/lib/cn';
import { PRIORITIES } from '../constants';
import { formatDueDate, isOverdue } from '../dates';

/**
 * `hidden` is a Set of CARD_FIELDS values. With `onOpen`, the title button
 * covers the whole card; without it the card is static.
 */
export function TaskCard({ task, today, hidden, onOpen }) {
  const priority = PRIORITIES.find((item) => item.value === task.priority);
  const overdue = isOverdue(task, today);
  const show = (field) => !hidden?.has(field);
  const { checklist } = task;

  return (
    <article className="border-line bg-raised shadow-card hover:border-line-strong has-[button:focus-visible]:border-accent relative grid gap-2.5 rounded-xl border p-3.5 transition-colors">
      {show('labels') && task.labels.length > 0 && (
        <ul aria-label="Labels" className="flex flex-wrap gap-1.5">
          {task.labels.map((label) => (
            <li key={label.name}>
              <Badge tone={label.tone}>{label.name}</Badge>
            </li>
          ))}
        </ul>
      )}

      <div className="grid gap-1">
        <h3 className="leading-snug font-semibold">
          {onOpen ? (
            <button
              type="button"
              onClick={() => onOpen(task)}
              className="text-left after:absolute after:inset-0 after:rounded-xl"
            >
              {task.title}
            </button>
          ) : (
            task.title
          )}
        </h3>
        {show('description') && task.description && (
          <p className="text-muted line-clamp-2 text-[13px]">{task.description}</p>
        )}
      </div>

      {show('progress') && checklist && (
        <div className="flex items-center gap-2">
          <ProgressBar
            label="Checklist progress"
            value={checklist.done}
            max={checklist.total}
            className="flex-1"
          />
          <span className="text-muted text-xs tabular-nums">
            {checklist.done}/{checklist.total}
          </span>
        </div>
      )}

      <div className="flex min-h-7 items-center gap-3 text-xs">
        <span className={cn('inline-flex items-center gap-1 font-medium', priority.tone)}>
          <Flag className="size-3.5" aria-hidden="true" />
          <span className="sr-only">Priority: </span>
          {priority.label}
        </span>
        {show('due') && task.dueDate && (
          <span
            className={cn(
              'inline-flex items-center gap-1',
              overdue ? 'text-danger font-medium' : 'text-muted',
            )}
          >
            <CalendarDays className="size-3.5" aria-hidden="true" />
            <span className="sr-only">{overdue ? 'Overdue, due ' : 'Due '}</span>
            <time dateTime={task.dueDate}>{formatDueDate(task.dueDate)}</time>
          </span>
        )}
        {show('assignees') && task.assignees.length > 0 && (
          <div className="ml-auto *:*:size-7">
            <AvatarGroup people={task.assignees} max={3} />
          </div>
        )}
      </div>
    </article>
  );
}
