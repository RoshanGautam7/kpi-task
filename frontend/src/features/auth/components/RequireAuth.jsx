import { Navigate, Outlet, useLocation } from 'react-router';
import { session } from '@/api/session';
import { ErrorState } from '@/components/ui/ErrorState';
import { Skeleton } from '@/components/ui/Skeleton';
import { useSession } from '../useSession';

/** Hides signed-in pages from visitors. The API makes the real decision. */
export function RequireAuth() {
  const { status } = useSession();
  const location = useLocation();

  if (status === 'loading') return <Skeleton className="w-48" />;
  if (status === 'error') {
    return (
      <ErrorState
        title="We could not check your session"
        description="Check your connection, then try again."
        onRetry={() => session.restore()}
      />
    );
  }
  if (status === 'signedOut') {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  return <Outlet />;
}
