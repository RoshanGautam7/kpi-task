import { getNavItems } from '@/app/navigation';
import { cn } from '@/lib/cn';
import { Brand } from './Brand';
import { SidebarNav } from './SidebarNav';

export function Sidebar({ className }) {
  return (
    <aside className={cn('border-line bg-surface flex-col gap-6 border-r p-4', className)}>
      <Brand className="px-2 py-1" />
      <SidebarNav items={getNavItems()} />
    </aside>
  );
}
