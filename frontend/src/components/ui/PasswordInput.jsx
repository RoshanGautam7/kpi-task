import { useId, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { cn } from '@/lib/cn';

// Mirrors Input, with a reveal toggle so people can check what they typed.
export function PasswordInput({ label, hint, error, className, id, ref, ...props }) {
  const generated = useId();
  const inputId = id ?? generated;
  const messageId = `${inputId}-message`;
  const message = error || hint;
  const [visible, setVisible] = useState(false);

  return (
    <div className="grid gap-1.5">
      <label htmlFor={inputId} className="text-[13px] font-medium">
        {label}
      </label>
      <div className="relative">
        <input
          id={inputId}
          ref={ref}
          type={visible ? 'text' : 'password'}
          aria-invalid={error ? true : undefined}
          aria-describedby={message ? messageId : undefined}
          className={cn(
            'border-line-strong bg-raised placeholder:text-muted h-11 w-full rounded-lg border px-3 pr-11 text-base transition-colors sm:h-9 sm:text-sm',
            'focus:border-accent aria-invalid:border-danger disabled:opacity-55',
            className,
          )}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((shown) => !shown)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          className="text-muted hover:text-ink focus-visible:ring-accent absolute inset-y-0 right-0 flex items-center rounded-r-lg px-3 outline-none focus-visible:ring-2"
        >
          {visible ? (
            <EyeOff className="size-4" aria-hidden="true" />
          ) : (
            <Eye className="size-4" aria-hidden="true" />
          )}
        </button>
      </div>
      {message && (
        <p id={messageId} className={cn('text-xs', error ? 'text-danger' : 'text-muted')}>
          {message}
        </p>
      )}
    </div>
  );
}
