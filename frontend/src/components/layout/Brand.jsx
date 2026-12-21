import { cn } from '@/lib/cn';

// The product mark: a check inside the accent tile. The name comes from
// configuration (__APP_NAME__), never a hardcoded literal.
export function Brand({ className }) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <span className="bg-accent text-accent-ink grid size-8 shrink-0 place-items-center rounded-lg">
        <svg viewBox="0 0 24 24" className="size-4" fill="none" aria-hidden="true">
          <path
            d="M5 13l4 4L19 7"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <span className="truncate text-[15px] font-semibold tracking-tight">{__APP_NAME__}</span>
    </div>
  );
}
