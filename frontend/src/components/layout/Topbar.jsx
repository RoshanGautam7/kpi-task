import { Menu } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ThemeToggle } from '@/components/ui/ThemeToggle';

export function Topbar({ onOpenMenu }) {
  return (
    <header className="border-line bg-canvas/80 sticky top-0 z-30 flex h-14 items-center gap-2 border-b px-4 backdrop-blur lg:px-6">
      <Button
        variant="ghost"
        size="icon"
        className="lg:hidden"
        aria-label="Open menu"
        onClick={onOpenMenu}
      >
        <Menu className="size-5" aria-hidden="true" />
      </Button>
      <div className="flex-1" />
      <ThemeToggle />
      {/* A user menu is added here once authentication is built. */}
    </header>
  );
}
