import { PageHeader } from '@/components/layout/PageHeader';
import { InviteMembersCard } from './InviteMembersCard';
import { MembersCard } from './MembersCard';

export function TeamPage() {
  return (
    <div>
      <PageHeader title="Team" description="See who is on the team and invite others." />
      <div className="grid gap-5">
        <MembersCard />
        <InviteMembersCard />
      </div>
    </div>
  );
}
