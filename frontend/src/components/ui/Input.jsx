import { useId } from 'react';
import { cn } from '@/lib/cn';

/** `hideLabel` keeps the label for screen readers only. */
export function Input({ label, hideLabel, hint, error, className, id, ...props }) {
  const generated = useId();
  const inputId = id ?? generated;
  const messageId = `${inputId}-message`;
  const message = error || hint;

  return (
    <div className="grid gap-1.5">
      <label htmlFor={inputId} className={cn('text-[13px] font-medium', hideLabel && 'sr-only')}>
        {label}
      </label>
      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={message ? messageId : undefined}
        // 16px on touch screens stops iOS zooming into the field.
        className={cn(
          'border-line-strong bg-raised placeholder:text-muted h-11 w-full rounded-lg border px-3 text-base transition-colors sm:h-9 sm:text-sm',
          'focus:border-accent aria-invalid:border-danger disabled:opacity-55',
          className,
        )}
        {...props}
      />
      {message && (
        <p id={messageId} className={cn('text-xs', error ? 'text-danger' : 'text-muted')}>
          {message}
        </p>
      )}
    </div>
  );
}
