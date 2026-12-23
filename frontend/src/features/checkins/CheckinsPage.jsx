import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown } from 'lucide-react';
import { useSearchParams } from 'react-router';
import { getCheckins } from '@/api/work';
import { PageHeader } from '@/components/layout/PageHeader';
import { Avatar } from '@/components/ui/Avatar';
import { Card } from '@/components/ui/Card';
import { ErrorState } from '@/components/ui/ErrorState';
import { Skeleton } from '@/components/ui/Skeleton';
import { Segmented } from '@/features/work/parts';
import { cn } from '@/lib/cn';
import { formatDateTime, formatDay, formatTime } from '@/lib/dates';

const PERIODS = [
  { value: 'today', label: 'Today', total: 'today' },
  { value: 'week', label: 'Last 7 days', total: 'in 7 days' },
  { value: 'month', label: 'Last 30 days', total: 'in 30 days' },
];

export function formatDuration(seconds) {
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
}

const span = (day) => `${formatTime(day.firstSeenAt)} to ${formatTime(day.lastSeenAt)}`;

function Person({ row, period }) {
  const [open, setOpen] = useState(false);
  const { person, days } = row;

  return (
    <li className="grid grid-cols-1 gap-2 py-4 first:pt-0 last:pb-0">
      <div className="flex items-center gap-3">
        <Avatar name={person.fullName} src={person.avatarUrl} className="size-9" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{person.fullName}</p>
          <p className="text-muted text-xs">
            {row.online ? (
              <span className="text-success font-medium">Online now</span>
            ) : row.lastSeenAt ? (
              `Last seen ${formatDateTime(row.lastSeenAt)}`
            ) : (
              'Not seen yet'
            )}
            {row.lastLoginAt && ` · signed in ${formatDateTime(row.lastLoginAt)}`}
          </p>
        </div>
        <p className="shrink-0 text-right">
          <span className="block text-lg font-semibold tabular-nums">
            {formatDuration(row.activeSeconds)}
          </span>
          <span className="text-muted block text-xs">{period.total}</span>
        </p>
      </div>

      {days.length > 0 && period.value === 'today' && (
        <p className="text-muted text-xs">Checked in {span(days[0])}</p>
      )}
      {days.length > 0 && period.value !== 'today' && (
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
            {days.length} {days.length === 1 ? 'day' : 'days'} active
          </button>
          {open && (
            <ul className="bg-sunken grid grid-cols-1 gap-2 rounded-lg p-3 text-xs">
              {days.map((day) => (
                <li key={day.day} className="flex flex-wrap justify-between gap-x-3">
                  <span className="font-medium">{formatDay(day.day)}</span>
                  <span className="text-muted">{span(day)}</span>
                  <span className="tabular-nums">{formatDuration(day.activeSeconds)}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </li>
  );
}

export function CheckinsPage() {
  const [params, setParams] = useSearchParams();
  const period = PERIODS.find((option) => option.value === params.get('period')) ?? PERIODS[0];
  const report = useQuery({
    queryKey: ['checkins', period.value],
    queryFn: () => getCheckins({ period: period.value }),
    refetchInterval: 60_000,
  });

  return (
    <>
      <PageHeader title="Check-ins" description="When people were here, in Nepal time." />

      <div className="mb-4">
        <Segmented
          label="Period"
          options={PERIODS}
          value={period.value}
          onChange={(value) => setParams({ period: value })}
        />
      </div>

      {report.isError ? (
        <ErrorState onRetry={report.refetch} />
      ) : report.data ? (
        <div className="grid grid-cols-1 gap-4">
          <Card>
            <ul aria-label="People" className="divide-line grid grid-cols-1 divide-y">
              {report.data.people.map((row) => (
                <Person key={row.person.id} row={row} period={period} />
              ))}
            </ul>
          </Card>
          <p className="text-muted text-xs">
            Recorded automatically while the app is open and in use, and paused after 5 minutes
            without input. It shows time spent in this app, not hours worked. Everyone on the team
            can see it.
          </p>
        </div>
      ) : (
        <Skeleton className="h-64 w-full" />
      )}
    </>
  );
}
