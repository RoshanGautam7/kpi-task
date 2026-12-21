import { cn } from '@/lib/cn';

export function Card({ className, ...props }) {
  return (
    <div
      className={cn('border-line bg-surface shadow-card rounded-xl border p-5', className)}
      {...props}
    />
  );
}
