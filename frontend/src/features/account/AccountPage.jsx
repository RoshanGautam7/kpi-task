import { PageHeader } from '@/components/layout/PageHeader';
import { ChangePasswordCard } from './ChangePasswordCard';
import { InviteMembersCard } from './InviteMembersCard';
import { ProfileCard } from './ProfileCard';
import { SessionsCard } from './SessionsCard';

export function AccountPage() {
  return (
    <div>
      <PageHeader title="Account" description="Manage your profile, security and team." />
      <div className="grid gap-5">
        <ProfileCard />
        <InviteMembersCard />
        <ChangePasswordCard />
        <SessionsCard />
      </div>
    </div>
  );
}
