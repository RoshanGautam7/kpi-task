import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { session } from '@/api/session';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { changePassword, getLoginHistory, getSessions, revokeSession } from '../api';
import { SchemaForm } from '../components/SchemaForm';
import { deviceName } from '../deviceName';
import { changePasswordSchema } from '../schemas';
import { useSession } from '../useSession';

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const formatted = (value) => dateTime.format(new Date(value));
const OUTCOMES = { SUCCESS: 'Signed in', BAD_CREDENTIALS: 'Wrong password' };

function Section({ title, description, action, children }) {
  return (
    <Card className="grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h2 className="text-base font-semibold">{title}</h2>
          <p className="text-muted">{description}</p>
        </div>
        {action}
      </div>
      {children}
    </Card>
  );
}

function PagedList({ queryKey, queryFn, empty, children }) {
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: [...queryKey, page],
    queryFn: (context) => queryFn(page, context),
    placeholderData: keepPreviousData,
  });

  if (query.isPending) return <Skeleton className="h-12 w-full" />;
  if (query.isError) {
    return (
      <ErrorState
        description={query.error.message}
        onRetry={query.refetch}
        retrying={query.isFetching}
      />
    );
  }

  const { items, meta } = query.data;
  const pages = Math.max(1, Math.ceil(meta.total / meta.pageSize));
  if (meta.total === 0) return <EmptyState title={empty} />;

  return (
    <>
      <ul className="divide-line divide-y">
        {items.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center gap-3 py-3">
            {children(item)}
          </li>
        ))}
      </ul>
      {(pages > 1 || page > 1) && (
        <div className="flex items-center justify-end gap-3">
          <span className="text-muted text-xs">
            Page {page} of {pages}
          </span>
          <Button
            variant="secondary"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={page >= pages}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </div>
      )}
    </>
  );
}

function Device({ title, detail, badge }) {
  return (
    <div className="min-w-0 flex-1 basis-48">
      <p className="flex flex-wrap items-center gap-2 font-medium">
        {title}
        {badge}
      </p>
      <p className="text-muted text-xs break-words">{detail}</p>
    </div>
  );
}

export function SecurityPage() {
  const { user } = useSession();
  const queryClient = useQueryClient();
  const notify = useToast();
  const key = ['account', user.id];
  const refreshLists = () => queryClient.invalidateQueries({ queryKey: key });
  const failed = (error) =>
    notify({ tone: 'danger', title: 'That did not work', description: error.message });

  const revoke = useMutation({
    mutationFn: ({ id }) => revokeSession(id),
    async onSuccess(_data, { current }) {
      if (current) return session.end();
      notify({ tone: 'success', title: 'Session ended' });
      await refreshLists();
    },
    onError: failed,
  });
  const everywhere = useMutation({ mutationFn: () => session.logoutAll(), onError: failed });

  return (
    <div className="animate-rise grid gap-6">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold">Security</h1>
        <p className="text-muted break-words">Signed in as {user.email}.</p>
        {!user.emailVerified && <p className="text-warning">Your email is not verified yet.</p>}
      </div>

      <Section title="Change password" description="Your other devices will be signed out.">
        <div className="max-w-sm">
          <SchemaForm
            schema={changePasswordSchema}
            submitLabel="Change password"
            onSubmit={async (values, reset) => {
              await changePassword(values);
              reset();
              notify({ tone: 'success', title: 'Password changed' });
              await refreshLists();
            }}
            fields={[
              {
                name: 'currentPassword',
                label: 'Current password',
                type: 'password',
                autoComplete: 'current-password',
              },
              {
                name: 'newPassword',
                label: 'New password',
                type: 'password',
                autoComplete: 'new-password',
                hint: 'At least 10 characters',
              },
            ]}
          />
        </div>
      </Section>

      <Section
        title="Active sessions"
        description="Devices currently signed in to your account."
        action={
          <Button
            variant="danger"
            onClick={() => everywhere.mutate()}
            loading={everywhere.isPending}
          >
            Sign out everywhere
          </Button>
        }
      >
        <PagedList queryKey={[...key, 'sessions']} queryFn={getSessions} empty="No active sessions">
          {(item) => (
            <>
              <Device
                title={deviceName(item.userAgent)}
                badge={item.current && <Badge tone="success">This device</Badge>}
                detail={`${item.ipAddress ?? 'Unknown address'} · last used ${formatted(item.lastUsedAt)}`}
              />
              <Button
                variant="secondary"
                size="sm"
                disabled={revoke.isPending}
                onClick={() => revoke.mutate(item)}
              >
                {item.current ? 'Sign out' : 'End session'}
              </Button>
            </>
          )}
        </PagedList>
      </Section>

      <Section title="Sign-in history" description="Recent attempts to sign in to your account.">
        <PagedList
          queryKey={[...key, 'logins']}
          queryFn={getLoginHistory}
          empty="No sign-ins recorded"
        >
          {(item) => (
            <Device
              title={OUTCOMES[item.outcome] ?? 'Sign-in refused'}
              detail={`${formatted(item.createdAt)} · ${item.ipAddress ?? 'Unknown address'} · ${deviceName(item.userAgent)}`}
            />
          )}
        </PagedList>
      </Section>
    </div>
  );
}
