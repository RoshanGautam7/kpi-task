import { useQuery } from '@tanstack/react-query';
import { Database, RotateCw, Server } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ErrorState } from '@/components/ui/ErrorState';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { getLiveness, getReadiness } from './api';

function databaseState(query) {
  if (query.isPending) return null;
  if (query.isSuccess && !query.isError) return { tone: 'success', label: 'Connected' };
  if (query.error?.code === 'NOT_READY') return { tone: 'danger', label: 'Unavailable' };
  return { tone: 'warning', label: 'Unknown' };
}

function ServiceRow({ icon: Icon, name, detail, state }) {
  return (
    <li className="flex items-center gap-3 py-3.5 first:pt-0 last:pb-0">
      <span className="bg-sunken text-muted flex size-10 shrink-0 items-center justify-center rounded-lg">
        <Icon className="size-4.5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-medium">{name}</p>
        <p className="text-muted text-xs">{detail}</p>
      </div>
      {state ? (
        <Badge tone={state.tone} dot>
          {state.label}
        </Badge>
      ) : (
        <Skeleton className="h-5 w-20 rounded-full" />
      )}
    </li>
  );
}

export function StatusPage() {
  const notify = useToast();
  const api = useQuery({ queryKey: ['system', 'liveness'], queryFn: getLiveness });
  const database = useQuery({ queryKey: ['system', 'readiness'], queryFn: getReadiness });
  const checking = api.isFetching || database.isFetching;

  async function checkAgain() {
    const [apiResult, databaseResult] = await Promise.all([api.refetch(), database.refetch()]);
    const healthy = !apiResult.isError && !databaseResult.isError;
    notify({
      tone: healthy ? 'success' : 'danger',
      title: healthy ? 'All services are running' : 'A service needs attention',
    });
  }

  return (
    <div className="animate-rise grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-1">
          <h1 className="text-2xl font-semibold">System status</h1>
          <p className="text-muted">Live checks against the API and its database.</p>
        </div>
        {!api.isError && (
          <Button variant="secondary" onClick={checkAgain} loading={checking}>
            {!checking && <RotateCw className="size-4" aria-hidden="true" />}
            Check again
          </Button>
        )}
      </div>

      <Card aria-busy={api.isPending}>
        {api.isError ? (
          <ErrorState
            title="The API is unreachable"
            description="Make sure the backend is running, then try again."
            onRetry={checkAgain}
            retrying={checking}
          />
        ) : (
          <ul className="divide-line divide-y">
            <ServiceRow
              icon={Server}
              name="API"
              detail={api.data ? `${api.data.app} is responding` : 'Checking'}
              state={api.isPending ? null : { tone: 'success', label: 'Running' }}
            />
            <ServiceRow
              icon={Database}
              name="Database"
              detail="PostgreSQL connection"
              state={databaseState(database)}
            />
          </ul>
        )}
      </Card>
    </div>
  );
}
