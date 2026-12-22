import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';

// Module level, so it runs only when the button appears.
const focus = (node) => node?.focus();

/** A delete button that asks once, in place, before doing anything permanent. */
export function ConfirmDelete({ label, warning, onConfirm, loading }) {
  const [asking, setAsking] = useState(false);

  if (!asking) {
    return (
      <Button variant="ghost" className="text-danger" onClick={() => setAsking(true)}>
        <Trash2 className="size-4" aria-hidden="true" />
        {label}
      </Button>
    );
  }
  return (
    <div role="alert" className="bg-danger-soft grid w-full gap-3 rounded-lg p-3">
      <p className="text-danger">{warning}</p>
      <div className="flex justify-end gap-2">
        {/* Focus lands on the safe choice, which also scrolls the question into view. */}
        <Button variant="secondary" size="sm" ref={focus} onClick={() => setAsking(false)}>
          Keep it
        </Button>
        <Button variant="danger" size="sm" loading={loading} onClick={onConfirm}>
          Delete permanently
        </Button>
      </div>
    </div>
  );
}
