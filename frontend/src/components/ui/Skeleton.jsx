import { cn } from '@/lib/cn';

export function Skeleton({ className }) {
  return (
    <div className={cn('bg-sunken h-4 animate-pulse rounded-md', className)} aria-hidden="true" />
  );
}
