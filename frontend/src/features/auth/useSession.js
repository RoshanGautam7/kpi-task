import { useEffect, useSyncExternalStore } from 'react';
import { session } from '@/api/session';

export function useSession() {
  const state = useSyncExternalStore(session.subscribe, session.getState);
  useEffect(() => {
    // Concurrent callers share one request.
    if (state.status === 'loading') session.restore();
  }, [state.status]);
  return state;
}
