import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, CalendarClock, CheckCircle2, FolderKanban, ListTodo } from 'lucide-react';
import { Link } from 'react-router';
import { getDashboard } from '@/api/work';
import { PageHeader } from '@/components/layout/PageHeader';
import { Avatar } from '@/components/ui/Avatar';
import { Card } from '@/components/ui/Card';
import { ErrorState } from '@/components/ui/ErrorState';
import { Skeleton } from '@/components/ui/Skeleton';
import { TaskDrawer } from '@/features/tasks/TaskDrawer';
import { TaskList } from '@/features/tasks/TaskList';
import { ActivityList } from '@/features/work/ActivityList';
import { useTaskPanel } from '@/features/work/hooks';
import { Progress } from '@/features/work/parts';
import { cn } from '@/lib/cn';
import { today } from '@/lib/dates';

const STATS = [
  { key: 'open', label: 'Open tasks', icon: ListTodo, to: '/tasks' },
  { key: 'overdue', label: 'Overdue', icon: AlertTriangle, to: '/tasks?view=overdue', alert: true },
  { key: 'dueSoon', label: 'Due in 7 days', icon: CalendarClock, to: '/tasks' },
  { key: 'completed', label: 'Done in 30 days', icon: CheckCircle2, to: '/tasks?view=completed' },
  { key: 'activeProjects', label: 'Active projects', icon: FolderKanban, to: '/projects' },
];

const Panel = ({ title, action, children }) => (
  <Card className="grid grid-cols-1 content-start gap-3">
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-base font-semibold">{title}</h2>
      {action}
    </div>
    {children}
  </Card>
);

const more = (to, label) => (
  <Link to={to} className="text-accent text-[13px] font-medium">
    {label}
  </Link>
);

export function DashboardPage() {
  const { taskId, openTask, closeTask } = useTaskPanel();
  const day = today();
  const summary = useQuery({
    queryKey: ['dashboard', day],
    queryFn: () => getDashboard({ today: day }),
  });
  const { data } = summary;

  return (
    <>
      <PageHeader title="Dashboard" description="Your work at a glance." />

      {summary.isError ? (
        <ErrorState onRetry={summary.refetch} />
      ) : (
        <>
          <ul className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            {STATS.map(({ key, label, icon: Icon, to, alert }) => (
              <li key={key} className="last:col-span-2 lg:last:col-span-1">
                <Card className="hover:border-line-strong relative grid gap-2 p-4 transition-colors">
                  <p className="text-muted flex items-center gap-2 text-xs font-medium">
                    <Icon className="size-4 shrink-0" aria-hidden="true" />
                    <Link to={to} className="after:absolute after:inset-0">
                      {label}
                    </Link>
                  </p>
                  {data ? (
                    <p
                      className={cn(
                        'text-2xl font-semibold tabular-nums',
                        alert && data.counts[key] > 0 && 'text-danger',
                      )}
                    >
                      {data.counts[key]}
                    </p>
                  ) : (
                    <Skeleton className="h-8 w-12" />
                  )}
                </Card>
              </li>
            ))}
          </ul>

          {data && (
            <div className="mt-4 grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
              <div className="grid grid-cols-1 gap-4">
                <Panel title="Your next tasks" action={more('/tasks', 'All my tasks')}>
                  {data.upcoming.length ? (
                    <TaskList tasks={data.upcoming} onOpen={openTask} />
                  ) : (
                    <p className="text-muted">You have no open tasks.</p>
                  )}
                </Panel>
                <Panel title="Recent activity">
                  <ActivityList entries={data.activity} linkTasks />
                </Panel>
              </div>

              <div className="grid grid-cols-1 gap-4">
                <Panel title="Projects" action={more('/projects', 'All projects')}>
                  {data.projects.length ? (
                    <ul className="grid grid-cols-1 gap-4">
                      {data.projects.map((project) => (
                        <li key={project.id} className="grid grid-cols-1 gap-1.5">
                          <Link
                            to={`/projects/${project.id}`}
                            className="hover:text-accent truncate font-medium"
                          >
                            {project.name}
                          </Link>
                          <Progress
                            progress={project.progress}
                            label={`Progress of ${project.name}`}
                          />
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-muted">No projects yet.</p>
                  )}
                </Panel>
                <Panel title="Team workload">
                  <p className="text-muted text-xs">Open project tasks per person.</p>
                  <ul className="grid gap-3">
                    {data.workload.map(({ person, open, overdue }) => (
                      <li key={person.id} className="flex items-center gap-3">
                        <Avatar name={person.fullName} src={person.avatarUrl} className="size-7" />
                        <span className="min-w-0 flex-1 truncate">{person.fullName}</span>
                        {overdue > 0 && (
                          <span className="text-danger text-xs">{overdue} overdue</span>
                        )}
                        <span className="text-muted text-xs tabular-nums">{open} open</span>
                      </li>
                    ))}
                  </ul>
                </Panel>
              </div>
            </div>
          )}
        </>
      )}

      <TaskDrawer taskId={taskId} onClose={closeTask} />
    </>
  );
}
