import { useState } from 'react';
import { Outlet } from 'react-router';
import { getNavItems } from '@/app/navigation';
import { Sidebar } from '@/components/layout/Sidebar';
import { SidebarNav } from '@/components/layout/SidebarNav';
import { Topbar } from '@/components/layout/Topbar';
import { Drawer } from '@/components/ui/Drawer';
import { useHeartbeat } from '@/features/checkins/useHeartbeat';

export function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  useHeartbeat();

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
      <Sidebar className="hidden lg:flex" />

      <div className="flex min-h-dvh min-w-0 flex-col">
        <Topbar onOpenMenu={() => setMenuOpen(true)} />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 lg:px-8">
          <Outlet />
        </main>
      </div>

      {/* Mobile navigation: the same items in a left drawer. */}
      <Drawer open={menuOpen} onOpenChange={setMenuOpen} side="left" title="Menu" className="w-72">
        <SidebarNav items={getNavItems()} onNavigate={() => setMenuOpen(false)} />
      </Drawer>
    </div>
  );
}
