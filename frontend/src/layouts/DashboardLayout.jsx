import { useState } from 'react';
import { Menu, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { Outlet } from 'react-router';
import { Brand } from '@/components/layout/Brand';
import { Sidebar } from '@/components/layout/Sidebar';
import { Topbar } from '@/components/layout/Topbar';
import { WorkspaceBadge } from '@/components/layout/WorkspaceBadge';
import { Button } from '@/components/ui/Button';
import { Drawer } from '@/components/ui/Drawer';
import { cn } from '@/lib/cn';
import { useStoredFlag } from '@/lib/useStoredFlag';

/**
 * App shell. Phones: drawer. Tablets: icon rail plus drawer. Desktop: fixed,
 * collapsible sidebar. `wide` removes the reading-width limit, for boards.
 */
export function DashboardLayout({ sections, workspace, wide = false, account, children }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsed, toggleCollapsed] = useStoredFlag('sidebar-collapsed');
  const labelClassName = collapsed ? 'sr-only' : 'md:sr-only lg:not-sr-only';
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;

  return (
    <div
      className={cn(
        'min-h-dvh md:grid md:grid-cols-[4.25rem_minmax(0,1fr)]',
        !collapsed && 'lg:grid-cols-[15rem_minmax(0,1fr)]',
      )}
    >
      <a
        href="#main"
        className="bg-accent text-accent-ink sr-only z-50 rounded-lg px-3 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>

      <aside className="border-line bg-surface sticky top-0 hidden h-dvh flex-col gap-4 overflow-x-hidden overflow-y-auto border-r p-3 md:flex">
        <div
          className={cn(
            'flex h-8 shrink-0 items-center justify-center',
            !collapsed && 'lg:justify-start lg:px-2',
          )}
        >
          <Brand labelClassName={labelClassName} />
        </div>
        {workspace && (
          <WorkspaceBadge
            {...workspace}
            className={cn(
              'justify-center border-transparent p-0',
              !collapsed && 'lg:border-line lg:justify-start lg:p-1.5',
            )}
            labelClassName={labelClassName}
          />
        )}
        <Sidebar sections={sections} rail={collapsed ? 'always' : 'auto'} />
        <Button
          variant="ghost"
          size="icon"
          className="mt-auto hidden self-end lg:inline-flex"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          onClick={toggleCollapsed}
        >
          <ToggleIcon className="size-4" aria-hidden="true" />
        </Button>
      </aside>

      <div className="min-w-0">
        <Topbar
          account={account}
          leading={
            <div className="flex items-center gap-2 lg:hidden">
              <Drawer
                side="left"
                title={<Brand />}
                open={menuOpen}
                onOpenChange={setMenuOpen}
                trigger={
                  <Button variant="ghost" size="icon" className="-ml-2" aria-label="Open menu">
                    <Menu className="size-5" aria-hidden="true" />
                  </Button>
                }
              >
                {workspace && <WorkspaceBadge {...workspace} />}
                <Sidebar sections={sections} onNavigate={() => setMenuOpen(false)} />
              </Drawer>
              <div className="md:hidden">
                <Brand />
              </div>
            </div>
          }
        />
        <main
          id="main"
          tabIndex={-1}
          className={cn('w-full px-4 py-6 lg:px-6', !wide && 'mx-auto max-w-5xl lg:py-8')}
        >
          {children ?? <Outlet />}
        </main>
      </div>
    </div>
  );
}
