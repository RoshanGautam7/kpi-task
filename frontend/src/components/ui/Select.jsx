import { useId } from 'react';
import { cn } from '@/lib/cn';

/** A native select, so phones use their own picker. `hideLabel` keeps it for screen readers. */
export function Select({ label, hideLabel, options, error, className, id, ...props }) {
  const generated = useId();
  const selectId = id ?? generated;

  return (
    <div className="grid gap-1.5">
      <label htmlFor={selectId} className={cn('text-[13px] font-medium', hideLabel && 'sr-only')}>
        {label}
      </label>
      <select
        id={selectId}
        aria-invalid={error ? true : undefined}
        className={cn(
          'border-line-strong bg-raised h-11 w-full min-w-0 rounded-lg border px-2.5 text-base transition-colors sm:h-9 sm:text-sm',
          'focus:border-accent aria-invalid:border-danger disabled:opacity-55',
          className,
        )}
        {...props}
      >
        {options.map(({ value, label: text }) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
      {error && <p className="text-danger text-xs">{error}</p>}
    </div>
  );
}
