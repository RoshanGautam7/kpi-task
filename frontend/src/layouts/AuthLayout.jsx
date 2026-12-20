import { Brand } from '@/components/layout/Brand';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { Card } from '@/components/ui/Card';

/** Centred single-card page, used for sign-in screens and standalone messages. */
export function AuthLayout({ children }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between p-4">
        <Brand />
        <ThemeToggle />
      </header>
      <main className="flex flex-1 items-center justify-center p-4 pb-16">
        <Card className="shadow-float w-full max-w-sm">{children}</Card>
      </main>
    </div>
  );
}
