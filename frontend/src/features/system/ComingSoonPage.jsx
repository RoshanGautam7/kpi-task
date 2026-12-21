import { Hammer } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';

export function ComingSoonPage({ title, description }) {
  return (
    <>
      <PageHeader title={title} description={description} />
      <Card className="p-0">
        <EmptyState
          icon={Hammer}
          title="Being built"
          description="This section is on the roadmap and will be implemented in an upcoming phase."
        />
      </Card>
    </>
  );
}
