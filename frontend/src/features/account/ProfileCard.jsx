import { Avatar } from '@/components/ui/Avatar';
import { useAuth } from '@/contexts/AuthContext';
import { SettingsCard } from './SettingsCard';

export function ProfileCard() {
  const { user } = useAuth();

  return (
    <SettingsCard title="Profile" description="Your account details.">
      <div className="flex items-center gap-4">
        <Avatar name={user.fullName} src={user.avatarUrl} className="size-12 text-sm" />
        <div className="grid min-w-0 gap-0.5">
          <p className="font-medium">{user.fullName}</p>
          <p className="text-muted truncate text-sm">
            @{user.username} · {user.email}
          </p>
        </div>
      </div>
    </SettingsCard>
  );
}
