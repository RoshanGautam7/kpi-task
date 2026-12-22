import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

/** The checklist of a task that does not exist yet. */
export function ChecklistDraft({ items, onChange }) {
  const [text, setText] = useState('');
  const add = () => {
    if (!text.trim()) return;
    onChange([...items, text.trim()]);
    setText('');
  };

  return (
    <fieldset className="grid min-w-0 grid-cols-1 gap-2">
      <legend className="mb-1.5 text-[13px] font-medium">Checklist</legend>
      {items.length > 0 && (
        <ul className="grid grid-cols-1 gap-1">
          {items.map((item, index) => (
            // Items may repeat, and the list only ever grows or loses one.
            <li key={`${index}-${item}`} className="flex items-center gap-2">
              <span className="min-w-0 flex-1 break-words">{item}</span>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Remove ${item}`}
                onClick={() => onChange(items.filter((_, other) => other !== index))}
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-end gap-2">
        <div className="flex-1">
          <Input
            label="New checklist item"
            hideLabel
            placeholder="A step, such as “Get two quotes”"
            maxLength={200}
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              // Enter adds the step instead of creating the task.
              if (event.key === 'Enter') {
                event.preventDefault();
                add();
              }
            }}
          />
        </div>
        <Button variant="secondary" onClick={add}>
          <Plus className="size-4" aria-hidden="true" />
          Add step
        </Button>
      </div>
    </fieldset>
  );
}
