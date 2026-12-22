import { useState } from 'react';
import { ListChecks, Plus } from 'lucide-react';
import { useSearchParams } from 'react-router';
import { listTasks } from '@/api/work';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Skeleton } from '@/components/ui/Skeleton';
import { PRIORITIES } from '@/features/work/constants';
import { usePaged, useTaskPanel } from '@/features/work/hooks';
import { LoadMore, Segmented } from '@/features/work/parts';
import { today } from '@/lib/dates';
import { useDebounced } from '@/lib/useDebounced';
import { TaskCreateModal } from './TaskCreateModal';
import { TaskDrawer } from './TaskDrawer';
import { TaskList } from './TaskList';

const VIEWS = [
  { value: 'open', label: 'Open', query: { scope: 'mine', state: 'open' } },
  { value: 'overdue', label: 'Overdue', query: { scope: 'mine', state: 'overdue' } },
  { value: 'completed', label: 'Completed', query: { scope: 'mine', state: 'completed' } },
  { value: 'created', label: 'Created by me', query: { scope: 'created', state: 'all' } },
  { value: 'archived', label: 'Archived', query: { scope: 'mine', state: 'archived' } },
];
const SORTS = [
  { value: 'due', label: 'Due date' },
  { value: 'priority', label: 'Priority' },
  { value: 'updated', label: 'Recently updated' },
  { value: 'created', label: 'Newest' },
];

export function MyTasksPage() {
  const [params, setParams] = useSearchParams();
  const view = VIEWS.find((option) => option.value === params.get('view')) ?? VIEWS[0];
  const [search, setSearch] = useState('');
  const [priority, setPriority] = useState('');
  const [sort, setSort] = useState('due');
  const [creating, setCreating] = useState(false);
  const { taskId, openTask, closeTask } = useTaskPanel();
  const term = useDebounced(search.trim());

  const tasks = usePaged(['tasks', 'list'], listTasks, {
    ...view.query,
    search: term,
    priority,
    sort,
    today: today(),
  });

  return (
    <>
      <PageHeader
        title="My Tasks"
        description="Everything assigned to you."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus className="size-4" aria-hidden="true" />
            New task
          </Button>
        }
      />

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
        <Segmented
          label="Show"
          options={VIEWS}
          value={view.value}
          onChange={(value) => setParams({ view: value })}
        />
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <div className="col-span-2 sm:w-52">
            <Input
              label="Search tasks"
              hideLabel
              type="search"
              placeholder="Search tasks"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <Select
            label="Priority"
            hideLabel
            options={[{ value: '', label: 'Any priority' }, ...PRIORITIES]}
            value={priority}
            onChange={(event) => setPriority(event.target.value)}
          />
          <Select
            label="Sort by"
            hideLabel
            options={SORTS}
            value={sort}
            onChange={(event) => setSort(event.target.value)}
          />
        </div>
      </div>

      <Card className="py-2">
        {tasks.isPending ? (
          <div className="grid gap-2 py-3">
            <Skeleton className="h-12" />
            <Skeleton className="h-12" />
          </div>
        ) : tasks.isError ? (
          <ErrorState onRetry={tasks.refetch} />
        ) : tasks.items.length === 0 ? (
          <EmptyState
            icon={ListChecks}
            title={term || priority ? 'No matching tasks' : 'Nothing here'}
            description={
              term || priority
                ? 'Try a different search or priority.'
                : 'Tasks in this view will appear here.'
            }
          />
        ) : (
          <TaskList tasks={tasks.items} onOpen={openTask} />
        )}
        <LoadMore list={tasks} />
      </Card>

      <TaskCreateModal open={creating} onClose={() => setCreating(false)} />
      <TaskDrawer taskId={taskId} onClose={closeTask} />
    </>
  );
}
