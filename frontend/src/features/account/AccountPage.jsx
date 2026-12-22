import { PageHeader } from '@/components/layout/PageHeader';
import { ChangePasswordCard } from './ChangePasswordCard';
import { ProfileCard } from './ProfileCard';
import { SessionsCard } from './SessionsCard';

export function AccountPage() {
  return (
    <div>
      <PageHeader title="Account" description="Manage your profile and security." />
      <div className="grid gap-5">
        <ProfileCard />
        <ChangePasswordCard />
        <SessionsCard />
      </div>
    </div>
  );
}
