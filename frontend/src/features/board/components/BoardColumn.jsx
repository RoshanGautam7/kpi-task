import { useId } from 'react';
import { cn } from '@/lib/cn';
import { TaskCard } from './TaskCard';

export function BoardColumn({ column, tasks, ...cardProps }) {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className="bg-sunken flex w-[min(18.5rem,82vw)] shrink-0 snap-start flex-col gap-3 rounded-2xl p-2.5"
    >
      <div className="flex items-center gap-2 px-1.5 pt-1">
        <span className={cn('size-2 rounded-full', column.dot)} aria-hidden="true" />
        <h2 id={headingId} className="font-semibold">
          {column.label}
        </h2>
        <span className="bg-surface text-muted rounded-md px-1.5 text-xs font-medium tabular-nums">
          {tasks.length}
          <span className="sr-only"> tasks</span>
        </span>
      </div>
      {tasks.length === 0 ? (
        <p className="text-muted border-line-strong/40 rounded-xl border border-dashed p-4 text-center text-xs">
          No tasks
        </p>
      ) : (
        <ul className="grid gap-2.5">
          {tasks.map((task) => (
            <li key={task.id}>
              <TaskCard task={task} {...cardProps} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
