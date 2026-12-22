import { useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MailPlus } from 'lucide-react';
import { createInvitation, listInvitations, revokeInvitation } from '@/api/auth';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Input } from '@/components/ui/Input';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { SettingsCard } from '@/features/account/SettingsCard';
import { formatDateTime } from '@/features/account/format';
import { toFormMessage } from '@/lib/formErrors';

const KEY = ['team', 'invitations'];

export function InviteMembersCard() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm();

  const invites = useQuery({
    queryKey: KEY,
    queryFn: () => listInvitations({ page: 1, pageSize: 100 }),
  });

  const revoke = useMutation({
    mutationFn: revokeInvitation,
    onSuccess: () => {
      toast({ title: 'Invitation revoked', tone: 'success' });
      queryClient.invalidateQueries({ queryKey: KEY });
    },
    onError: () => toast({ title: 'Could not revoke the invitation', tone: 'danger' }),
  });

  const onSubmit = async ({ email }) => {
    try {
      await createInvitation({ email });
      reset();
      toast({ title: 'Invitation sent', description: email, tone: 'success' });
      queryClient.invalidateQueries({ queryKey: KEY });
    } catch (error) {
      setError('email', { message: toFormMessage(error) });
    }
  };

  return (
    <SettingsCard
      title="Invite a teammate"
      description="Send an invitation by email. Everyone on the team has the same access."
    >
      <form
        onSubmit={handleSubmit(onSubmit)}
        className="flex flex-col gap-3 sm:flex-row sm:items-start"
        noValidate
      >
        <div className="flex-1">
          <Input
            label="Email address"
            type="email"
            placeholder="teammate@company.com"
            error={errors.email?.message}
            {...register('email', { required: 'Enter an email address' })}
          />
        </div>
        <Button type="submit" loading={isSubmitting} className="sm:mt-6">
          <MailPlus className="size-4" aria-hidden="true" />
          Send invite
        </Button>
      </form>

      <div className="border-line border-t pt-4">
        <p className="text-muted mb-3 text-xs font-medium tracking-wide uppercase">
          Pending invitations
        </p>
        {invites.isPending ? (
          <div className="grid gap-2">
            <Skeleton className="h-12" />
            <Skeleton className="h-12" />
          </div>
        ) : invites.isError ? (
          <ErrorState onRetry={invites.refetch} />
        ) : invites.data.items.length === 0 ? (
          <Alert tone="info">No pending invitations. Invite a teammate above.</Alert>
        ) : (
          <ul className="grid gap-2">
            {invites.data.items.map((invite) => (
              <li
                key={invite.id}
                className="border-line flex items-center gap-3 rounded-lg border p-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{invite.email}</p>
                  <p className="text-muted truncate text-xs">
                    Invited {invite.invitedBy ? `by ${invite.invitedBy} ` : ''}· expires{' '}
                    {formatDateTime(invite.expiresAt)}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  loading={revoke.isPending && revoke.variables === invite.id}
                  onClick={() => revoke.mutate(invite.id)}
                >
                  Revoke
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </SettingsCard>
  );
}
