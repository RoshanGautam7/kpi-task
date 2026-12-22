import { Outlet } from 'react-router';
import { Brand } from '@/components/layout/Brand';
import { ThemeToggle } from '@/components/ui/ThemeToggle';

/** Centred, chrome-free layout for the sign-in, invitation and recovery screens. */
export function AuthLayout() {
  return (
    <div className="bg-canvas text-ink flex min-h-dvh flex-col">
      <header className="flex items-center justify-between px-5 py-4 sm:px-8 sm:py-6">
        <Brand />
        <ThemeToggle />
      </header>
      <main className="flex flex-1 flex-col items-center justify-center px-5 pb-20">
        <div className="w-full max-w-sm">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
