import { useState } from 'react';
import { X } from 'lucide-react';
import * as api from '@/api/work';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/contexts/AuthContext';
import { useWorkMutation } from '@/features/work/hooks';
import { formatDay, today } from '@/lib/dates';

/** Where people say ahead of time that they will miss a meeting, and why. */
export function Absences({ upcoming }) {
  const { user } = useAuth();
  const toast = useToast();
  const [day, setDay] = useState(today);
  const [reason, setReason] = useState('');
  const save = useWorkMutation(api.saveAbsence, {
    onSuccess: () => {
      setReason('');
      toast({ title: 'The team can see your notice', tone: 'success' });
    },
  });
  const remove = useWorkMutation(api.removeAbsence, { failed: 'Could not remove the notice' });

  return (
    <Card className="grid grid-cols-1 gap-3">
      <div>
        <h2 className="text-base font-semibold">Can’t make a meeting?</h2>
        <p className="text-muted text-xs">Say which day and why. Everyone on the team sees it.</p>
      </div>
      <form
        className="grid grid-cols-1 items-end gap-2 sm:grid-cols-[11rem_minmax(0,1fr)_auto]"
        onSubmit={(event) => {
          event.preventDefault();
          if (day && reason.trim()) save.mutate({ day, reason: reason.trim() });
        }}
      >
        <Input label="Day" type="date" value={day} onChange={(e) => setDay(e.target.value)} />
        <Input
          label="Reason"
          maxLength={200}
          placeholder="Such as “Doctor’s appointment”"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
        <Button type="submit" loading={save.isPending} disabled={!day || !reason.trim()}>
          Let the team know
        </Button>
      </form>
      {upcoming.length > 0 && (
        <ul aria-label="Coming absences" className="divide-line grid grid-cols-1 divide-y">
          {upcoming.map((notice) => (
            <li key={notice.id} className="flex items-center gap-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="font-medium">
                  {notice.person.fullName}
                  <span className="text-muted font-normal"> · {formatDay(notice.day)}</span>
                </p>
                <p className="text-muted text-xs break-words">{notice.reason}</p>
              </div>
              {notice.person.id === user.id && (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove your notice for ${formatDay(notice.day)}`}
                  onClick={() => remove.mutate(notice.id)}
                >
                  <X className="size-4" aria-hidden="true" />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
