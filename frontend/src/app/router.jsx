import { createBrowserRouter } from 'react-router';

function HomePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-2 p-8 text-center">
      <h1 className="text-xl font-semibold tracking-tight">{__APP_NAME__}</h1>
      <p className="text-sm text-[var(--color-text-muted)]">
        Clean slate. The application is ready to be rebuilt.
      </p>
    </main>
  );
}

export const router = createBrowserRouter([
  { path: '/', element: <HomePage /> },
  { path: '*', element: <HomePage /> },
]);
