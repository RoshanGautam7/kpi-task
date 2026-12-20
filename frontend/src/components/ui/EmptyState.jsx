import { Inbox } from 'lucide-react';
import { cn } from '@/lib/cn';

export function EmptyState({ icon: Icon = Inbox, title, description, action, className }) {
  return (
    <div className={cn('flex flex-col items-center gap-3 px-6 py-10 text-center', className)}>
      <span className="bg-sunken text-muted flex size-11 items-center justify-center rounded-xl">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <div className="grid max-w-sm gap-1">
        <h2 className="text-base font-semibold">{title}</h2>
        {description && <p className="text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}
