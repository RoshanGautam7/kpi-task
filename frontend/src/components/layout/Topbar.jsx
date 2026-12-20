import { UserMenu } from '@/features/auth/components/UserMenu';
import { ThemeToggle } from '@/components/ui/ThemeToggle';

/** `account` is off on the design sample, which has no real user. */
export function Topbar({ leading, account = true }) {
  return (
    <header className="border-line bg-surface sticky top-0 z-30 flex h-14 items-center gap-2 border-b px-4 lg:px-6">
      {leading}
      <div className="ml-auto flex items-center gap-1">
        <ThemeToggle />
        {account && <UserMenu />}
      </div>
    </header>
  );
}
