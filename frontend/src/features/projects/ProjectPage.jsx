import { useState } from 'react';
import { Archive, ArchiveRestore, ArrowLeft, ListChecks, Pencil, Plus, Trash2 } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router';
import {
  deleteProject,
  extendProject,
  listTasks,
  projectActivity,
  setProjectArchived,
} from '@/api/work';
import { PageHeader } from '@/components/layout/PageHeader';
import { AvatarGroup } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { Skeleton } from '@/components/ui/Skeleton';
import { TaskCreateModal } from '@/features/tasks/TaskCreateModal';
import { TaskDrawer } from '@/features/tasks/TaskDrawer';
import { TaskList } from '@/features/tasks/TaskList';
import { ActivityList } from '@/features/work/ActivityList';
import { DeadlineHistory, ExtendDeadline } from '@/features/work/Deadlines';
import { isClosed, PRIORITIES, PROJECT_STATUSES } from '@/features/work/constants';
import { usePaged, useProject, useTaskPanel, useWorkMutation } from '@/features/work/hooks';
import { DueDate, LoadMore, OptionBadge, Progress, Segmented } from '@/features/work/parts';
import { formatDay, today } from '@/lib/dates';
import { useDebounced } from '@/lib/useDebounced';
import { ProjectFormModal } from './ProjectFormModal';
import { people } from './ProjectsPage';
import { TaskBoard } from './TaskBoard';

const VIEWS = [
  { value: 'list', label: 'List' },
  { value: 'board', label: 'Board' },
  { value: 'activity', label: 'Activity' },
];
const STATES = [
  { value: 'all', label: 'All tasks' },
  { value: 'open', label: 'Open' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'completed', label: 'Completed' },
  { value: 'archived', label: 'Archived' },
];

function Tasks({ project, view, onOpen }) {
  const [search, setSearch] = useState('');
  const [state, setState] = useState('all');
  const [assigneeId, setAssigneeId] = useState('');
  const [priority, setPriority] = useState('');
  const term = useDebounced(search.trim());

  const tasks = usePaged(['tasks', 'list'], listTasks, {
    projectId: project.id,
    state,
    assigneeId,
    priority,
    search: term,
    pageSize: 100,
    today: today(),
  });

  return (
    <>
      <div className="mb-3 grid grid-cols-2 gap-2 sm:flex">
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
          label="Show"
          hideLabel
          options={STATES}
          value={state}
          onChange={(event) => setState(event.target.value)}
        />
        <Select
          label="Assignee"
          hideLabel
          options={[
            { value: '', label: 'Anyone' },
            ...project.members.map((m) => ({ value: m.id, label: m.fullName })),
          ]}
          value={assigneeId}
          onChange={(event) => setAssigneeId(event.target.value)}
        />
        <Select
          label="Priority"
          hideLabel
          options={[{ value: '', label: 'Any priority' }, ...PRIORITIES]}
          value={priority}
          onChange={(event) => setPriority(event.target.value)}
        />
      </div>

      {tasks.isPending ? (
        <Skeleton className="h-32" />
      ) : tasks.isError ? (
        <ErrorState onRetry={tasks.refetch} />
      ) : view === 'board' ? (
        <TaskBoard tasks={tasks.items} onOpen={onOpen} frozen={project.archived} />
      ) : (
        <Card className="py-2">
          {tasks.items.length === 0 ? (
            <EmptyState
              icon={ListChecks}
              title="No tasks here"
              description="Tasks matching these filters will appear here."
            />
          ) : (
            <TaskList
              tasks={tasks.items.toSorted((a, b) => isClosed(a) - isClosed(b))}
              onOpen={onOpen}
              showProject={false}
            />
          )}
        </Card>
      )}
      <LoadMore list={tasks} />
    </>
  );
}

/** Extending the project's deadline, and why it has moved before. */
function Deadline({ project }) {
  const extend = useWorkMutation((body) => extendProject(project.id, body), {
    failed: 'Could not extend the deadline',
  });
  const canExtend = project.dueDate && !project.archived && project.status !== 'COMPLETED';
  if (!canExtend && !project.extensions.length) return null;

  return (
    <div className="mb-4 grid grid-cols-1 gap-3">
      {canExtend && (
        <ExtendDeadline
          current={project.dueDate}
          saving={extend.isPending}
          onExtend={(body, done) => extend.mutate(body, { onSuccess: done })}
        />
      )}
      {project.extensions.length > 0 && (
        <Card className="grid gap-3">
          <h2 className="text-base font-semibold">Deadline changes</h2>
          <DeadlineHistory extensions={project.extensions} />
        </Card>
      )}
    </div>
  );
}

function Activity({ projectId }) {
  const activity = usePaged(
    ['projects', 'activity', projectId],
    (params) => projectActivity(projectId, params),
    { pageSize: 20 },
  );
  return (
    <Card>
      {activity.isPending ? (
        <Skeleton className="h-32" />
      ) : activity.isError ? (
        <ErrorState onRetry={activity.refetch} />
      ) : (
        <ActivityList entries={activity.items} linkTasks within="project" />
      )}
      <LoadMore list={activity} />
    </Card>
  );
}

export function ProjectPage() {
  const { projectId } = useParams();
  const [view, setView] = useState('list');
  const [editing, setEditing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const navigate = useNavigate();
  const { taskId, openTask, closeTask } = useTaskPanel();
  const project = useProject(projectId);
  const archive = useWorkMutation((archived) => setProjectArchived(projectId, archived), {
    onSuccess: () => setArchiving(false),
  });

  const remove = useWorkMutation(() => deleteProject(projectId), {
    failed: 'Could not delete the project',
    deletes: projectId,
    onSuccess: () => navigate('/projects'),
  });

  const back = (
    <Link to="/projects" className="text-muted hover:text-ink mb-3 inline-flex items-center gap-1">
      <ArrowLeft className="size-4" aria-hidden="true" />
      All projects
    </Link>
  );

  if (project.isPending) return <Skeleton className="h-48" />;
  if (project.isError) {
    return (
      <>
        {back}
        <ErrorState title="This project is not available" onRetry={project.refetch} />
      </>
    );
  }
  const { data } = project;

  return (
    <>
      {back}
      <PageHeader
        title={data.name}
        description={data.description}
        actions={
          <div className="flex flex-wrap gap-2">
            {data.archived ? (
              <Button loading={archive.isPending} onClick={() => archive.mutate(false)}>
                <ArchiveRestore className="size-4" aria-hidden="true" />
                Restore
              </Button>
            ) : (
              <>
                <Button onClick={() => setCreating(true)}>
                  <Plus className="size-4" aria-hidden="true" />
                  New task
                </Button>
                <Button variant="secondary" onClick={() => setEditing(true)}>
                  <Pencil className="size-4" aria-hidden="true" />
                  Edit
                </Button>
                <Button variant="secondary" onClick={() => setArchiving(true)}>
                  <Archive className="size-4" aria-hidden="true" />
                  Archive
                </Button>
              </>
            )}
            <Button variant="ghost" className="text-danger" onClick={() => setDeleting(true)}>
              <Trash2 className="size-4" aria-hidden="true" />
              Delete
            </Button>
          </div>
        }
      />

      <Card className="mb-4 grid gap-4 grid-cols-1 md:grid-cols-[minmax(0,1fr)_16rem] md:items-center">
        <div className="text-muted flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
          {data.archived && <span className="text-warning font-semibold">Archived</span>}
          <OptionBadge options={PROJECT_STATUSES} value={data.status} prefix="Status" />
          <OptionBadge options={PRIORITIES} value={data.priority} prefix="Priority" />
          {data.startDate && <span>Started {formatDay(data.startDate)}</span>}
          <DueDate day={data.dueDate} closed={data.status === 'COMPLETED'} />
          <AvatarGroup people={people(data.members)} max={6} />
        </div>
        <Progress progress={data.progress} label="Project progress" />
      </Card>
      <Deadline project={data} />

      <div className="mb-3 flex">
        <Segmented label="View" options={VIEWS} value={view} onChange={setView} />
      </div>
      {view === 'activity' ? (
        <Activity projectId={projectId} />
      ) : (
        <Tasks project={data} view={view} onOpen={openTask} />
      )}

      <ProjectFormModal open={editing} onClose={() => setEditing(false)} project={data} />
      <TaskCreateModal open={creating} onClose={() => setCreating(false)} projectId={projectId} />
      <TaskDrawer taskId={taskId} onClose={closeTask} />
      <Modal
        open={deleting}
        onOpenChange={setDeleting}
        title={data.deletable ? 'Delete project?' : 'This project cannot be deleted'}
        description={
          data.deletable
            ? `“${data.name}” and all its tasks, files and history are deleted. This cannot be undone.`
            : 'It has completed tasks. Archive it instead to move it out of the way.'
        }
      >
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDeleting(false)}>
            {data.deletable ? 'Cancel' : 'Close'}
          </Button>
          {data.deletable && (
            <Button variant="danger" loading={remove.isPending} onClick={() => remove.mutate()}>
              Delete permanently
            </Button>
          )}
        </div>
      </Modal>
      <Modal
        open={archiving}
        onOpenChange={setArchiving}
        title="Archive project?"
        description="Its tasks are kept but cannot be changed until you restore it."
      >
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setArchiving(false)}>
            Cancel
          </Button>
          <Button loading={archive.isPending} onClick={() => archive.mutate(true)}>
            Archive project
          </Button>
        </div>
      </Modal>
    </>
  );
}
