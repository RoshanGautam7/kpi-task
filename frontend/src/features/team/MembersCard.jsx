import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { listMembers, removeMember, unlockMember } from '@/api/auth';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ErrorState } from '@/components/ui/ErrorState';
import { Modal } from '@/components/ui/Modal';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/contexts/AuthContext';
import { SettingsCard } from '@/features/account/SettingsCard';
import { toFormMessage } from '@/lib/formErrors';
import { SetPasswordForm } from './SetPasswordForm';

const KEY = ['team', 'members'];

export function MembersCard() {
  const { user } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [removing, setRemoving] = useState(null);
  const [resetting, setResetting] = useState(null);

  // Refreshed often enough that a teammate's lockout shows up without a reload.
  const members = useQuery({ queryKey: KEY, queryFn: listMembers, refetchInterval: 30_000 });

  const useMemberAction = (action, done, failed) =>
    useMutation({
      mutationFn: (member) => action(member.id),
      onSuccess: (_data, member) =>
        toast({ title: done, description: member.fullName, tone: 'success' }),
      onError: (error) =>
        toast({ title: failed, description: toFormMessage(error), tone: 'danger' }),
      onSettled: () => {
        setRemoving(null);
        return queryClient.invalidateQueries({ queryKey: KEY });
      },
    });
  const unlock = useMemberAction(unlockMember, 'Account unlocked', 'Could not unlock the account');
  const remove = useMemberAction(removeMember, 'Member removed', 'Could not remove the member');

  // Removed accounts are kept for history but are no longer part of the team.
  const active = members.data?.items.filter((member) => member.status === 'ACTIVE') ?? [];

  return (
    <SettingsCard title="Members" description="Everyone who can sign in to this team.">
      {members.isPending ? (
        <div className="grid gap-2">
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
        </div>
      ) : members.isError ? (
        <ErrorState onRetry={members.refetch} />
      ) : (
        <ul className="grid gap-2">
          {active.map((member) => (
            <li
              key={member.id}
              className="border-line flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <Avatar name={member.fullName} src={member.avatarUrl} />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-medium">{member.fullName}</p>
                    {member.id === user.id && <Badge tone="accent">You</Badge>}
                    {member.locked && (
                      <Badge tone="danger" dot>
                        Locked
                      </Badge>
                    )}
                  </div>
                  <p className="text-muted truncate text-xs">
                    @{member.username} · {member.email}
                  </p>
                </div>
              </div>
              {member.id !== user.id && (
                <div className="flex flex-wrap justify-end gap-1">
                  {member.locked && (
                    <Button
                      variant="secondary"
                      size="sm"
                      aria-label={`Unlock ${member.fullName}`}
                      loading={unlock.isPending && unlock.variables.id === member.id}
                      onClick={() => unlock.mutate(member)}
                    >
                      Unlock
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Set password for ${member.fullName}`}
                    onClick={() => setResetting(member)}
                  >
                    Set password
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Remove ${member.fullName}`}
                    onClick={() => setRemoving(member)}
                  >
                    Remove
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={resetting !== null}
        onOpenChange={(open) => !open && setResetting(null)}
        title="Set a new password"
        description={
          resetting
            ? `${resetting.fullName} will be signed out everywhere and unlocked. Tell them the new password.`
            : undefined
        }
      >
        {resetting && <SetPasswordForm member={resetting} onDone={() => setResetting(null)} />}
      </Modal>

      <Modal
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title="Remove member?"
        description={
          removing
            ? `${removing.fullName} will be signed out everywhere and can no longer sign in.`
            : undefined
        }
      >
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setRemoving(null)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={remove.isPending}
            onClick={() => remove.mutate(removing)}
          >
            Remove member
          </Button>
        </div>
      </Modal>
    </SettingsCard>
  );
}
