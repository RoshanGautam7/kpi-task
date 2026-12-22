import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { listMembers, removeMember } from '@/api/auth';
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

const KEY = ['team', 'members'];

export function MembersCard() {
  const { user } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [target, setTarget] = useState(null);

  const members = useQuery({ queryKey: KEY, queryFn: listMembers });

  const remove = useMutation({
    mutationFn: (member) => removeMember(member.id),
    onSuccess: (_data, member) => {
      toast({ title: 'Member removed', description: member.fullName, tone: 'success' });
      setTarget(null);
      // Their pending invitations are revoked too.
      queryClient.invalidateQueries({ queryKey: ['team'] });
    },
    onError: (error) => {
      toast({
        title: 'Could not remove the member',
        description: toFormMessage(error),
        tone: 'danger',
      });
      setTarget(null);
      queryClient.invalidateQueries({ queryKey: KEY });
    },
  });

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
              className="border-line flex items-center gap-3 rounded-lg border p-3"
            >
              <Avatar name={member.fullName} src={member.avatarUrl} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-medium">{member.fullName}</p>
                  {member.id === user.id && <Badge tone="accent">You</Badge>}
                </div>
                <p className="text-muted truncate text-xs">{member.email}</p>
              </div>
              {member.id !== user.id && (
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Remove ${member.fullName}`}
                  onClick={() => setTarget(member)}
                >
                  Remove
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={target !== null}
        onOpenChange={(open) => !open && setTarget(null)}
        title="Remove member?"
        description={
          target
            ? `${target.fullName} will be signed out everywhere and can no longer sign in. Invitations they sent are revoked.`
            : undefined
        }
      >
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setTarget(null)}>
            Cancel
          </Button>
          <Button variant="danger" loading={remove.isPending} onClick={() => remove.mutate(target)}>
            Remove member
          </Button>
        </div>
      </Modal>
    </SettingsCard>
  );
}
