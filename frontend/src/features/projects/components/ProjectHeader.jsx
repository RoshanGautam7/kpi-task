import { FolderKanban } from 'lucide-react';
import { AvatarGroup } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';

export function ProjectHeader({ name, description, status, members }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex min-w-0 items-center gap-3">
        <span className="bg-accent text-accent-ink flex size-11 shrink-0 items-center justify-center rounded-xl">
          <FolderKanban className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold">{name}</h1>
            {status && (
              <Badge tone={status.tone} dot>
                {status.label}
              </Badge>
            )}
          </div>
          {description && <p className="text-muted">{description}</p>}
        </div>
      </div>
      <div className="flex items-center gap-3">
        <AvatarGroup people={members} max={4} />
        <span className="text-muted text-xs">{members.length} members</span>
      </div>
    </header>
  );
}
