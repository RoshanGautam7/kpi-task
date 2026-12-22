import { useState } from 'react';
import { updateTask } from '@/api/work';
import { AvatarGroup } from '@/components/ui/Avatar';
import { cn } from '@/lib/cn';
import { StatusSelect } from '@/features/tasks/TaskList';
import { isClosed, PRIORITIES, TASK_STATUSES } from '@/features/work/constants';
import { useWorkMutation } from '@/features/work/hooks';
import { DueDate, OptionBadge } from '@/features/work/parts';
import { people } from './ProjectsPage';

/**
 * A column per status. Cards can be dragged with a mouse; the status menu on each
 * card does the same for touch and keyboard.
 */
export function TaskBoard({ tasks, onOpen, frozen }) {
  const [over, setOver] = useState(null);
  const move = useWorkMutation(({ id, status }) => updateTask(id, { status }));

  const drop = (event, status) => {
    event.preventDefault();
    setOver(null);
    const task = tasks.find((other) => other.id === event.dataTransfer.getData('text/plain'));
    if (task && task.status !== status) move.mutate({ id: task.id, status });
  };

  return (
    <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 lg:mx-0 lg:px-0">
      {TASK_STATUSES.map((column) => {
        const cards = tasks.filter((task) => task.status === column.value);
        return (
          <section
            key={column.value}
            aria-label={column.label}
            onDragOver={(event) => {
              if (frozen) return;
              event.preventDefault();
              setOver(column.value);
            }}
            onDragLeave={() => setOver(null)}
            onDrop={(event) => !frozen && drop(event, column.value)}
            className={cn(
              'bg-sunken flex w-64 shrink-0 snap-start flex-col gap-2 rounded-xl p-2',
              over === column.value && 'outline-accent outline-2 outline-dashed',
            )}
          >
            <h2 className="flex justify-between px-1 text-[13px] font-semibold">
              {column.label}
              <span className="text-muted tabular-nums">{cards.length}</span>
            </h2>
            {cards.map((task) => (
              <article
                key={task.id}
                draggable={!frozen}
                onDragStart={(event) => event.dataTransfer.setData('text/plain', task.id)}
                className="bg-surface border-line shadow-card grid gap-2 rounded-lg border p-3"
              >
                <button
                  type="button"
                  onClick={() => onOpen(task.id)}
                  className={cn(
                    'hover:text-accent text-left font-medium break-words',
                    isClosed(task) && 'text-muted',
                  )}
                >
                  {task.title}
                </button>
                <div className="text-muted flex flex-wrap items-center gap-2 text-xs">
                  <OptionBadge options={PRIORITIES} value={task.priority} prefix="Priority" />
                  <DueDate day={task.dueDate} closed={isClosed(task)} />
                </div>
                <AvatarGroup max={3} people={people(task.assignees)} />
                <StatusSelect task={task} />
              </article>
            ))}
          </section>
        );
      })}
    </div>
  );
}
