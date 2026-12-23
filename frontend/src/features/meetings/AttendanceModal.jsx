import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Textarea } from '@/components/ui/Textarea';

/** `people` are `{ person, reason }`; the reason shows why someone may be away. */
function AttendanceForm({ people, initial, notes: initialNotes, onSave, onCancel, saving }) {
  const [present, setPresent] = useState(initial);
  const [notes, setNotes] = useState(initialNotes);
  const toggle = (id) =>
    setPresent(present.includes(id) ? present.filter((other) => other !== id) : [...present, id]);
  const all = people.every(({ person }) => present.includes(person.id));

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSave({ attendeeIds: present, notes });
      }}
    >
      <fieldset className="grid min-w-0 gap-2">
        <legend className="mb-2 text-[13px] font-medium">Who attended?</legend>
        {people.map(({ person, reason }) => (
          <label
            key={person.id}
            className="border-line has-checked:border-accent has-checked:bg-accent-soft flex min-h-11 items-center gap-3 rounded-lg border px-3 py-2"
          >
            <input
              type="checkbox"
              className="accent-accent size-4 shrink-0"
              checked={present.includes(person.id)}
              onChange={() => toggle(person.id)}
            />
            <span className="min-w-0">
              <span className="block">{person.fullName}</span>
              {reason && (
                <span className="text-muted block text-xs break-words">
                  Said they can’t make it: {reason}
                </span>
              )}
            </span>
          </label>
        ))}
        <Button
          variant="ghost"
          size="sm"
          className="justify-self-start"
          onClick={() => setPresent(all ? [] : people.map(({ person }) => person.id))}
        >
          {all ? 'Clear all' : 'Select all'}
        </Button>
      </fieldset>
      <Textarea
        label="Notes (optional)"
        maxLength={5000}
        value={notes}
        onChange={(event) => setNotes(event.target.value)}
      />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" loading={saving}>
          Save meeting
        </Button>
      </div>
    </form>
  );
}

export function AttendanceModal({ open, onClose, title, ...form }) {
  return (
    <Modal open={open} onOpenChange={(next) => !next && onClose()} title={title}>
      {open && <AttendanceForm {...form} onCancel={onClose} />}
    </Modal>
  );
}
