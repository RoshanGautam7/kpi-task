import { LoaderCircle } from 'lucide-react';

export function FullPageLoader({ label = 'Loading' }) {
  return (
    <div className="bg-canvas text-muted flex min-h-dvh items-center justify-center">
      <LoaderCircle className="size-6 animate-spin" aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </div>
  );
}
