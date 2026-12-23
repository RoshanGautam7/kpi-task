import { ListChecks, Paperclip } from 'lucide-react';
import { updateTask } from '@/api/work';
import { AvatarGroup } from '@/components/ui/Avatar';
import { Select } from '@/components/ui/Select';
import { cn } from '@/lib/cn';
import { isClosed, PRIORITIES, TASK_STATUSES } from '@/features/work/constants';
import { useWorkMutation } from '@/features/work/hooks';
import { DueDate, OptionBadge } from '@/features/work/parts';

/** Status can be changed right in a list, except where the task is frozen. */
export function StatusSelect({ task, className }) {
  const change = useWorkMutation((status) => updateTask(task.id, { status }));
  return (
    <Select
      label={`Status of ${task.title}`}
      hideLabel
      options={TASK_STATUSES}
      value={change.isPending ? change.variables : task.status}
      disabled={change.isPending || task.archived || task.project?.archived}
      onChange={(event) => change.mutate(event.target.value)}
      className={cn('sm:h-8 sm:text-[13px]', className)}
    />
  );
}

export function TaskList({ tasks, onOpen, showProject = true }) {
  return (
    <ul className="divide-line divide-y">
      {tasks.map((task) => (
        <li key={task.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:gap-4">
          <div className="min-w-0 flex-1">
            <button
              type="button"
              onClick={() => onOpen(task.id)}
              className={cn(
                'hover:text-accent block max-w-full truncate text-left font-medium',
                isClosed(task) && 'text-muted line-through',
              )}
            >
              {task.title}
            </button>
            <div className="text-muted mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              <span className="tabular-nums">#{task.number}</span>
              {showProject && <span>{task.project?.name ?? 'Personal'}</span>}
              <DueDate day={task.dueDate} closed={isClosed(task)} />
              {task.extensionCount > 0 && <span className="text-warning">Extended</span>}
              {task.checklist.total > 0 && (
                <span className="inline-flex items-center gap-1">
                  <ListChecks className="size-3.5" aria-hidden="true" />
                  <span className="sr-only">Checklist </span>
                  {task.checklist.done}/{task.checklist.total}
                </span>
              )}
              {task.attachmentCount > 0 && (
                <span className="inline-flex items-center gap-1">
                  <Paperclip className="size-3.5" aria-hidden="true" />
                  <span className="sr-only">Files </span>
                  {task.attachmentCount}
                </span>
              )}
              <OptionBadge options={PRIORITIES} value={task.priority} prefix="Priority" />
            </div>
          </div>
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-16">
              <AvatarGroup
                max={3}
                people={task.assignees.map((person) => ({
                  id: person.id,
                  name: person.fullName,
                  src: person.avatarUrl,
                }))}
              />
            </div>
            <div className="w-36">
              <StatusSelect task={task} />
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
