import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Monitor } from 'lucide-react';
import { listSessions, revokeSession } from '@/api/auth';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/contexts/AuthContext';
import { SettingsCard } from './SettingsCard';
import { formatDateTime } from '@/lib/dates';
import { deviceLabel } from './format';

const KEY = ['account', 'sessions'];

export function SessionsCard() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { logoutEverywhere } = useAuth();

  const { data, isPending, isError, refetch } = useQuery({
    queryKey: KEY,
    queryFn: () => listSessions({ page: 1, pageSize: 100 }),
  });

  const revoke = useMutation({
    mutationFn: revokeSession,
    onSuccess: () => {
      toast({ title: 'Device signed out', tone: 'success' });
      queryClient.invalidateQueries({ queryKey: KEY });
    },
    onError: () => toast({ title: 'Could not sign out that device', tone: 'danger' }),
  });

  return (
    <SettingsCard
      title="Active sessions"
      description="Devices currently signed in to your account."
      actions={
        <Button
          variant="secondary"
          size="sm"
          onClick={() => logoutEverywhere()}
          disabled={isPending || isError}
        >
          Sign out all devices
        </Button>
      }
    >
      {isPending ? (
        <div className="grid gap-2">
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
        </div>
      ) : isError ? (
        <ErrorState onRetry={refetch} />
      ) : data.items.length === 0 ? (
        <EmptyState icon={Monitor} title="No active sessions" />
      ) : (
        <ul className="grid gap-2">
          {data.items.map((session) => (
            <li
              key={session.id}
              className="border-line flex items-center gap-3 rounded-lg border p-3"
            >
              <span className="bg-sunken text-muted grid size-9 shrink-0 place-items-center rounded-lg">
                <Monitor className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-medium">{deviceLabel(session.userAgent)}</p>
                  {session.current && (
                    <Badge tone="accent" dot>
                      This device
                    </Badge>
                  )}
                </div>
                <p className="text-muted truncate text-xs">
                  {session.ipAddress ?? 'Unknown IP'} · last active{' '}
                  {formatDateTime(session.lastUsedAt)}
                </p>
              </div>
              {!session.current && (
                <Button
                  variant="ghost"
                  size="sm"
                  loading={revoke.isPending && revoke.variables === session.id}
                  onClick={() => revoke.mutate(session.id)}
                >
                  Sign out
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </SettingsCard>
  );
}
