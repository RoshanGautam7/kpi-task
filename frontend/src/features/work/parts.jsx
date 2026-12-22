import { CalendarDays } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { formatDay, today } from '@/lib/dates';
import { find } from './constants';

export function OptionBadge({ options, value, prefix }) {
  const option = find(options, value);
  return (
    <Badge tone={option.tone} dot>
      {prefix && <span className="sr-only">{prefix}: </span>}
      {option.label}
    </Badge>
  );
}

export function DueDate({ day, closed }) {
  if (!day) return null;
  const overdue = !closed && day < today();
  return (
    <span className={cn('inline-flex items-center gap-1', overdue && 'text-danger font-medium')}>
      <CalendarDays className="size-3.5" aria-hidden="true" />
      {overdue ? 'Overdue · ' : <span className="sr-only">Due </span>}
      {formatDay(day)}
    </span>
  );
}

export function Progress({ progress, label }) {
  return (
    <div className="grid gap-1.5">
      <div className="text-muted flex justify-between text-xs">
        <span>
          {progress.completed} of {progress.total} tasks done
        </span>
        <span className="tabular-nums">{progress.percent}%</span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={progress.percent}
        aria-valuemin={0}
        aria-valuemax={100}
        className="bg-sunken h-1.5 overflow-hidden rounded-full"
      >
        <div className="bg-accent h-full rounded-full" style={{ width: `${progress.percent}%` }} />
      </div>
    </div>
  );
}

/** A row of mutually exclusive views. */
export function Segmented({ label, options, value, onChange }) {
  return (
    <div
      role="group"
      aria-label={label}
      className="bg-sunken flex gap-1 overflow-x-auto rounded-lg p-1"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            'h-10 shrink-0 rounded-md px-3 text-[13px] font-medium sm:h-8',
            value === option.value ? 'bg-raised shadow-card' : 'text-muted hover:text-ink',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function LoadMore({ list }) {
  if (!list.hasNextPage) return null;
  return (
    <div className="flex items-center justify-center gap-3 pt-4">
      <p className="text-muted text-xs">
        Showing {list.items.length} of {list.total}
      </p>
      <Button
        variant="secondary"
        size="sm"
        loading={list.isFetchingNextPage}
        onClick={() => list.fetchNextPage()}
      >
        Load more
      </Button>
    </div>
  );
}
