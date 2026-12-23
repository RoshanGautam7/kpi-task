import { useState } from 'react';
import { CalendarPlus } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { formatDateTime, formatDay } from '@/lib/dates';

const dayAfter = (day) => {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, date + 1)).toISOString().slice(0, 10);
};

/** A button that opens in place to ask for the new date and the reason. */
export function ExtendDeadline({ current, onExtend, saving }) {
  const [open, setOpen] = useState(false);
  const [dueDate, setDueDate] = useState('');
  const [note, setNote] = useState('');
  const close = () => {
    setOpen(false);
    setDueDate('');
    setNote('');
  };

  if (!open) {
    return (
      <Button
        variant="secondary"
        size="sm"
        className="justify-self-start"
        onClick={() => setOpen(true)}
      >
        <CalendarPlus className="size-4" aria-hidden="true" />
        Extend deadline
      </Button>
    );
  }
  return (
    <form
      aria-label="Extend deadline"
      className="border-line grid gap-3 rounded-lg border p-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (dueDate > current && note.trim()) onExtend({ dueDate, note: note.trim() }, close);
      }}
    >
      <Input
        label="New deadline"
        type="date"
        min={dayAfter(current)}
        hint={`It is ${formatDay(current)} now.`}
        value={dueDate}
        onChange={(event) => setDueDate(event.target.value)}
      />
      <Textarea
        label="Why is it being extended?"
        rows={2}
        maxLength={500}
        value={note}
        onChange={(event) => setNote(event.target.value)}
      />
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={close}>
          Cancel
        </Button>
        <Button
          type="submit"
          size="sm"
          loading={saving}
          disabled={!(dueDate > current) || !note.trim()}
        >
          Extend
        </Button>
      </div>
    </form>
  );
}

export function DeadlineHistory({ extensions }) {
  return (
    <ul aria-label="Deadline changes" className="grid grid-cols-1 gap-3">
      {extensions.map((change) => (
        <li key={change.id} className="border-warning grid gap-0.5 border-l-2 pl-3">
          <p className="font-medium">
            {formatDay(change.from)} → {formatDay(change.to)}
          </p>
          <p className="break-words">{change.note}</p>
          <p className="text-muted text-xs">
            {change.by.fullName} · {formatDateTime(change.createdAt)}
          </p>
        </li>
      ))}
    </ul>
  );
}
