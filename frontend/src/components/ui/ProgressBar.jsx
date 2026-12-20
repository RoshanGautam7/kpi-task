import { cn } from '@/lib/cn';

export function ProgressBar({ label, value, max = 100, className }) {
  const percent = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className={cn('bg-sunken h-1.5 overflow-hidden rounded-full', className)}
    >
      <div
        className={cn('h-full rounded-full', percent === 100 ? 'bg-success' : 'bg-accent')}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}
