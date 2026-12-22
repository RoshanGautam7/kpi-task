import { Paperclip } from 'lucide-react';
import { ACCEPTED } from './files';

/** A button that opens the file chooser. Choosing hands over the files at once. */
export function FilePicker({ onPick, disabled, label = 'Add files' }) {
  return (
    <label className="border-line bg-raised shadow-card hover:bg-sunken has-focus-visible:outline-accent has-disabled:opacity-55 inline-flex h-10 cursor-pointer items-center gap-2 justify-self-start rounded-lg border px-3 text-[13px] font-medium has-focus-visible:outline-2 sm:h-8">
      <Paperclip className="size-4" aria-hidden="true" />
      {label}
      <input
        type="file"
        multiple
        accept={ACCEPTED}
        disabled={disabled}
        className="sr-only"
        onChange={(event) => {
          onPick([...event.target.files]);
          // Lets the same file be chosen again.
          event.target.value = '';
        }}
      />
    </label>
  );
}
