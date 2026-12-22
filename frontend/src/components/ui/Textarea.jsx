import { useId } from 'react';
import { cn } from '@/lib/cn';

export function Textarea({ label, hideLabel, error, className, id, rows = 3, ...props }) {
  const generated = useId();
  const textareaId = id ?? generated;

  return (
    <div className="grid gap-1.5">
      <label htmlFor={textareaId} className={cn('text-[13px] font-medium', hideLabel && 'sr-only')}>
        {label}
      </label>
      <textarea
        id={textareaId}
        rows={rows}
        aria-invalid={error ? true : undefined}
        className={cn(
          'border-line-strong bg-raised placeholder:text-muted w-full rounded-lg border px-3 py-2 text-base transition-colors sm:text-sm',
          'focus:border-accent aria-invalid:border-danger disabled:opacity-55',
          className,
        )}
        {...props}
      />
      {error && <p className="text-danger text-xs">{error}</p>}
    </div>
  );
}
