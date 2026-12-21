import { CalendarClock, CheckCircle2, FolderKanban, ListTodo } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';

// Real KPI figures are wired in once tasks and projects exist. Until then the
// tiles show a neutral placeholder rather than invented numbers.
const STATS = [
  { label: 'Active tasks', icon: ListTodo },
  { label: 'Due soon', icon: CalendarClock },
  { label: 'Completed', icon: CheckCircle2 },
  { label: 'Active projects', icon: FolderKanban },
];

export function DashboardPage() {
  return (
    <>
      <PageHeader title="Dashboard" description="Your work at a glance." />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {STATS.map(({ label, icon: Icon }) => (
          <Card key={label} className="flex items-center gap-4">
            <span className="bg-sunken text-muted grid size-10 place-items-center rounded-lg">
              <Icon className="size-5" aria-hidden="true" />
            </span>
            <div className="grid gap-0.5">
              <p className="text-muted text-xs font-medium">{label}</p>
              <p className="text-2xl font-semibold tabular-nums">—</p>
            </div>
          </Card>
        ))}
      </div>

      <Card className="mt-4 p-0">
        <EmptyState
          title="Nothing to show yet"
          description="Projects and tasks will appear here once they exist. These sections are being built next."
        />
      </Card>
    </>
  );
}
