import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CalendarCheck, Pencil, Play, Square } from 'lucide-react';
import * as api from '@/api/work';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Skeleton } from '@/components/ui/Skeleton';
import { ConfirmDelete } from '@/features/work/ConfirmDelete';
import { usePaged, useWorkMutation } from '@/features/work/hooks';
import { LoadMore } from '@/features/work/parts';
import { formatDay, formatDuration, formatTime } from '@/lib/dates';
import { Absences } from './Absences';
import { AttendanceModal } from './AttendanceModal';

const seconds = (meeting) => (Date.parse(meeting.endedAt) - Date.parse(meeting.startedAt)) / 1000;

function InProgress({ meeting, summary, upcoming }) {
  const [ending, setEnding] = useState(false);
  const end = useWorkMutation((body) => api.endMeeting(meeting.id, body), {
    failed: 'Could not end the meeting',
    onSuccess: () => setEnding(false),
  });
  const cancel = useWorkMutation(() => api.deleteMeeting(meeting.id), {
    failed: 'Could not cancel the meeting',
  });
  const reasons = new Map(
    upcoming.filter((n) => n.day === meeting.day).map((n) => [n.person.id, n.reason]),
  );

  return (
    <Card className="border-accent flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="text-base font-semibold">Meeting in progress</h2>
        <p className="text-muted text-xs">
          Started {formatTime(meeting.startedAt)} by {meeting.startedBy.fullName}
        </p>
      </div>
      <Button onClick={() => setEnding(true)}>
        <Square className="size-4" aria-hidden="true" />
        End meeting
      </Button>
      <ConfirmDelete
        label="Cancel this meeting"
        warning="Nothing is recorded for a cancelled meeting."
        loading={cancel.isPending}
        onConfirm={() => cancel.mutate()}
      />
      <AttendanceModal
        open={ending}
        onClose={() => setEnding(false)}
        title="End meeting"
        people={summary.map(({ person }) => ({ person, reason: reasons.get(person.id) }))}
        initial={[]}
        notes=""
        saving={end.isPending}
        onSave={end.mutate}
      />
    </Card>
  );
}

function PastMeeting({ meeting }) {
  const [editing, setEditing] = useState(false);
  const update = useWorkMutation((body) => api.updateMeeting(meeting.id, body), {
    onSuccess: () => setEditing(false),
  });
  const remove = useWorkMutation(() => api.deleteMeeting(meeting.id), {
    failed: 'Could not delete the meeting',
  });
  const people = [
    ...meeting.attended.map((person) => ({ person })),
    ...meeting.missed.map(({ person, reason }) => ({ person, reason })),
  ];

  return (
    <li className="grid grid-cols-1 gap-2 py-4 first:pt-0 last:pb-0">
      <div>
        <h3 className="font-semibold">{formatDay(meeting.day)}</h3>
        <p className="text-muted text-xs">
          {formatTime(meeting.startedAt)} to {formatTime(meeting.endedAt)} ·{' '}
          {formatDuration(seconds(meeting))}
        </p>
      </div>
      <p className="break-words">
        <span className="text-success font-medium">Attended: </span>
        {meeting.attended.map((person) => person.fullName).join(', ') || 'nobody'}
      </p>
      {meeting.missed.length > 0 && (
        <div>
          <p className="text-danger font-medium">Missed</p>
          <ul className="grid grid-cols-1 gap-1">
            {meeting.missed.map(({ person, reason, toldAfterwards }) => (
              <li key={person.id} className="break-words">
                {person.fullName}
                <span className="text-muted">
                  {' — '}
                  {reason ?? 'no reason given'}
                  {toldAfterwards && ' (added after the meeting)'}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {meeting.notes && (
        <p className="text-muted break-words whitespace-pre-wrap">{meeting.notes}</p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>
          <Pencil className="size-4" aria-hidden="true" />
          Edit attendance
        </Button>
        <ConfirmDelete
          label="Delete"
          warning="This removes the meeting and its attendance for good."
          loading={remove.isPending}
          onConfirm={() => remove.mutate()}
        />
      </div>
      <AttendanceModal
        open={editing}
        onClose={() => setEditing(false)}
        title={`Meeting on ${formatDay(meeting.day)}`}
        people={people}
        initial={meeting.attended.map((person) => person.id)}
        notes={meeting.notes}
        saving={update.isPending}
        onSave={update.mutate}
      />
    </li>
  );
}

export function MeetingsPage() {
  // Refetched often so that a meeting someone else starts shows up.
  const overview = useQuery({
    queryKey: ['meetings', 'overview'],
    queryFn: api.getMeetingOverview,
    refetchInterval: 30_000,
  });
  const meetings = usePaged(['meetings', 'history'], api.listMeetings, { pageSize: 10 });
  const start = useWorkMutation(api.startMeeting, { failed: 'Could not start the meeting' });
  const { data } = overview;

  return (
    <>
      <PageHeader
        title="Meetings"
        description="Who attended, and who could not."
        actions={
          data &&
          !data.ongoing && (
            <Button loading={start.isPending} onClick={() => start.mutate()}>
              <Play className="size-4" aria-hidden="true" />
              Start meeting
            </Button>
          )
        }
      />

      {overview.isError || meetings.isError ? (
        <ErrorState
          onRetry={() => {
            overview.refetch();
            meetings.refetch();
          }}
        />
      ) : !data || meetings.isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {data.ongoing && (
            <InProgress
              key={data.ongoing.id}
              meeting={data.ongoing}
              summary={data.summary}
              upcoming={data.upcoming}
            />
          )}
          <Absences upcoming={data.upcoming} />

          <Card className="grid grid-cols-1 gap-3">
            <h2 className="text-base font-semibold">Attendance</h2>
            <ul aria-label="Attendance" className="grid grid-cols-1 gap-2">
              {data.summary.map((row) => (
                <li key={row.person.id} className="flex flex-wrap justify-between gap-x-3">
                  <span className="font-medium">{row.person.fullName}</span>
                  <span className="text-muted text-xs">
                    attended {row.attended} of {row.attended + row.missed}
                    {row.missed > 0 &&
                      ` · missed ${row.missed}, ${row.missedWithReason} with a reason`}
                  </span>
                </li>
              ))}
            </ul>
          </Card>

          <Card className="grid grid-cols-1 gap-3">
            <h2 className="text-base font-semibold">Past meetings</h2>
            {meetings.items.length ? (
              <ul className="divide-line grid grid-cols-1 divide-y">
                {meetings.items.map((meeting) => (
                  <PastMeeting key={meeting.id} meeting={meeting} />
                ))}
              </ul>
            ) : (
              <EmptyState
                icon={CalendarCheck}
                title="No meetings yet"
                description="Press Start meeting when the next one begins."
              />
            )}
            <LoadMore list={meetings} />
          </Card>
        </div>
      )}
    </>
  );
}
