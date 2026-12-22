import { PageHeader } from '@/components/layout/PageHeader';
import { AddMemberCard } from './AddMemberCard';
import { MembersCard } from './MembersCard';

export function TeamPage() {
  return (
    <div>
      <PageHeader title="Team" description="See who is on the team and add others." />
      <div className="grid gap-5">
        <MembersCard />
        <AddMemberCard />
      </div>
    </div>
  );
}
