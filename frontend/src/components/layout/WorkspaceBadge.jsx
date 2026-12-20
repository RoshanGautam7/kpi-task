import { initials } from '@/components/ui/Avatar';
import { cn } from '@/lib/cn';

/** Names the current workspace. Switching arrives with workspaces (Phase 4). */
export function WorkspaceBadge({ name, detail, className, labelClassName }) {
  return (
    <div
      className={cn('border-line flex items-center gap-2.5 rounded-lg border p-1.5', className)}
      title={name}
    >
      <span
        aria-hidden="true"
        className="bg-violet-soft text-violet flex size-7 shrink-0 items-center justify-center rounded-md text-xs font-semibold"
      >
        {initials(name)}
      </span>
      <span className={cn('min-w-0 flex-1 leading-tight', labelClassName)}>
        <span className="block truncate font-semibold">{name}</span>
        <span className="text-muted block truncate text-xs">{detail}</span>
      </span>
    </div>
  );
}
