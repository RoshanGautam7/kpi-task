import { useState } from 'react';
import { resendVerification } from '@/api/auth';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/contexts/AuthContext';
import { SettingsCard } from './SettingsCard';

export function ProfileCard() {
  const { user } = useAuth();
  const toast = useToast();
  const [sending, setSending] = useState(false);

  const resend = async () => {
    setSending(true);
    try {
      await resendVerification({ email: user.email });
      toast({
        title: 'Verification email sent',
        description: 'Check your inbox.',
        tone: 'success',
      });
    } catch {
      toast({
        title: 'Could not send the email',
        description: 'Please try again.',
        tone: 'danger',
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <SettingsCard title="Profile" description="Your account details.">
      <div className="flex items-center gap-4">
        <Avatar name={user.fullName} src={user.avatarUrl} className="size-12 text-sm" />
        <div className="grid gap-0.5">
          <p className="font-medium">{user.fullName}</p>
          <p className="text-muted text-sm">{user.email}</p>
        </div>
        <div className="ml-auto">
          {user.emailVerified ? (
            <Badge tone="success" dot>
              Verified
            </Badge>
          ) : (
            <Badge tone="warning" dot>
              Unverified
            </Badge>
          )}
        </div>
      </div>
      {!user.emailVerified && (
        <div className="border-line flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-muted text-sm">Verify your email to secure your account.</p>
          <Button variant="secondary" size="sm" loading={sending} onClick={resend}>
            Resend verification
          </Button>
        </div>
      )}
    </SettingsCard>
  );
}
