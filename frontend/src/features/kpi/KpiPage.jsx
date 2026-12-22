import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown } from 'lucide-react';
import { useSearchParams } from 'react-router';
import { getKpi } from '@/api/work';
import { PageHeader } from '@/components/layout/PageHeader';
import { Avatar } from '@/components/ui/Avatar';
import { Card } from '@/components/ui/Card';
import { ErrorState } from '@/components/ui/ErrorState';
import { Skeleton } from '@/components/ui/Skeleton';
import { TaskDrawer } from '@/features/tasks/TaskDrawer';
import { useTaskPanel } from '@/features/work/hooks';
import { Segmented } from '@/features/work/parts';
import { cn } from '@/lib/cn';
import { formatDay, today } from '@/lib/dates';

const PERIODS = [
  { value: 'month', label: 'This month' },
  { value: 'last_month', label: 'Last month' },
  { value: 'last_90_days', label: 'Last 90 days' },
  { value: 'all', label: 'All time' },
];

const rateText = (rate) => (rate === null ? '—' : `${rate}%`);
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

function Totals({ team }) {
  const totals = [
    { label: 'Finished on time', value: rateText(team.rate) },
    { label: 'On time', value: team.onTime },
    { label: 'Finished late', value: team.late, alert: team.late > 0 },
    { label: 'Overdue now', value: team.overdue, alert: team.overdue > 0 },
  ];
  return (
    <ul aria-label="Team totals" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {totals.map(({ label, value, alert }) => (
        <li key={label}>
          <Card className="grid gap-2 p-4">
            <p className="text-muted text-xs font-medium">{label}</p>
            <p className={cn('text-2xl font-semibold tabular-nums', alert && 'text-danger')}>
              {value}
            </p>
          </Card>
        </li>
      ))}
    </ul>
  );
}

function Person({ row, onOpen }) {
  const [open, setOpen] = useState(false);
  const { person, rate, missed } = row;
  const counts = [
    `${row.onTime} on time`,
    `${row.late} late`,
    `${row.overdue} overdue`,
    row.pending > 0 && `${row.pending} not due yet`,
    row.noDueDate > 0 && `${row.noDueDate} done with no due date`,
  ].filter(Boolean);

  return (
    <li className="grid grid-cols-1 gap-2 py-4 first:pt-0 last:pb-0">
      <div className="flex items-center gap-3">
        <Avatar name={person.fullName} src={person.avatarUrl} className="size-9" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{person.fullName}</p>
          <p className="text-muted text-xs">{counts.join(' · ')}</p>
        </div>
        <p className="text-right">
          <span className="block text-lg font-semibold tabular-nums">{rateText(rate)}</span>
          <span className="text-muted block text-xs">on time</span>
        </p>
      </div>
      {rate !== null && (
        <div
          role="progressbar"
          aria-label={`${person.fullName} on time`}
          aria-valuenow={rate}
          aria-valuemin={0}
          aria-valuemax={100}
          className="bg-sunken h-1.5 overflow-hidden rounded-full"
        >
          <div className="bg-accent h-full rounded-full" style={{ width: `${rate}%` }} />
        </div>
      )}
      {missed.length > 0 && (
        <>
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="text-accent flex h-10 items-center gap-1 justify-self-start text-[13px] font-medium sm:h-8"
          >
            <ChevronDown
              className={cn('size-4 transition-transform', open && 'rotate-180')}
              aria-hidden="true"
            />
            {plural(missed.length, 'missed deadline')}
          </button>
          {open && (
            <ul className="bg-sunken grid grid-cols-1 gap-3 rounded-lg p-3">
              {missed.map((task) => (
                <li key={task.id} className="grid grid-cols-1 gap-0.5">
                  <button
                    type="button"
                    onClick={() => onOpen(task.id)}
                    className="hover:text-accent justify-self-start text-left font-medium break-words"
                  >
                    {task.title}
                  </button>
                  <p className="text-muted text-xs">
                    {task.projectName} · due {formatDay(task.dueDate)} ·{' '}
                    <span className="text-danger">
                      {task.completedOn ? 'finished' : 'still open,'} {plural(task.daysLate, 'day')}{' '}
                      late
                    </span>
                  </p>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </li>
  );
}

export function KpiPage() {
  const [params, setParams] = useSearchParams();
  const period = PERIODS.find((option) => option.value === params.get('period'))?.value ?? 'month';
  const { taskId, openTask, closeTask } = useTaskPanel();
  const query = { period, today: today(), zone: Intl.DateTimeFormat().resolvedOptions().timeZone };
  const report = useQuery({ queryKey: ['kpi', query], queryFn: () => getKpi(query) });
  const { data } = report;

  return (
    <>
      <PageHeader title="KPI" description="Were tasks finished by their due date?" />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented
          label="Period"
          options={PERIODS}
          value={period}
          onChange={(value) => setParams({ period: value })}
        />
        {data?.from && (
          <p className="text-muted text-xs">
            Tasks due {formatDay(data.from)} to {formatDay(data.to)}
          </p>
        )}
      </div>

      {report.isError ? (
        <ErrorState onRetry={report.refetch} />
      ) : data ? (
        <div className="grid grid-cols-1 gap-4">
          <Totals team={data.team} />
          <Card>
            <ul aria-label="People" className="divide-line grid grid-cols-1 divide-y">
              {data.people.map((row) => (
                <Person key={row.person.id} row={row} onOpen={openTask} />
              ))}
            </ul>
          </Card>
          <p className="text-muted text-xs">
            Counts project tasks by their due date. Finishing on the due date is on time, and a
            shared task counts for everyone on it. Personal and cancelled tasks are left out.
          </p>
        </div>
      ) : (
        <Skeleton className="h-64 w-full" />
      )}

      <TaskDrawer taskId={taskId} onClose={closeTask} />
    </>
  );
}
