import { MoreHorizontal } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Avatar, AvatarGroup } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Dropdown, DropdownItem } from '@/components/ui/Dropdown';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';
import { Tooltip } from '@/components/ui/Tooltip';

const PEOPLE = [
  { id: '1', name: 'Maya Chen' },
  { id: '2', name: 'Jon Bell' },
  { id: '3', name: 'Priya Nair' },
  { id: '4', name: 'Tomas Ruiz' },
  { id: '5', name: 'Lena Fox' },
];

// Full class names, so Tailwind keeps them in the build.
const SWATCHES = [
  { tone: 'accent', className: 'bg-accent' },
  { tone: 'success', className: 'bg-success' },
  { tone: 'warning', className: 'bg-warning' },
  { tone: 'danger', className: 'bg-danger' },
  { tone: 'violet', className: 'bg-violet' },
  { tone: 'teal', className: 'bg-teal' },
];

function Section({ title, children }) {
  return (
    <section className="grid gap-3">
      <h2 className="text-muted text-xs font-semibold tracking-wide uppercase">{title}</h2>
      {children}
    </section>
  );
}

export function StyleguidePage() {
  const notify = useToast();

  return (
    <div className="grid gap-8 pb-10">
      <PageHeader
        title="Styleguide"
        description="The design system that every screen is built from."
      />

      <Section title="Typography">
        <Card className="grid gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">Page title</h1>
          <h2 className="text-lg font-semibold">Section heading</h2>
          <p>Body text sets the default rhythm for the interface.</p>
          <p className="text-muted text-sm">Muted metadata and secondary detail.</p>
        </Card>
      </Section>

      <Section title="Colour">
        <div className="flex flex-wrap gap-3">
          {SWATCHES.map(({ tone, className }) => (
            <div key={tone} className="grid gap-1.5 text-center">
              <span className={`size-12 rounded-lg ${className}`} />
              <span className="text-muted text-xs capitalize">{tone}</span>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Buttons">
        <div className="flex flex-wrap items-center gap-3">
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Danger</Button>
          <Button loading>Saving</Button>
          <Tooltip content="More actions">
            <Button variant="secondary" size="icon" aria-label="More actions">
              <MoreHorizontal className="size-4" aria-hidden="true" />
            </Button>
          </Tooltip>
          <Dropdown trigger={<Button variant="secondary">Menu</Button>} label="Actions">
            <DropdownItem onSelect={() => notify({ title: 'Edited', tone: 'neutral' })}>
              Edit
            </DropdownItem>
            <DropdownItem onSelect={() => notify({ title: 'Archived', tone: 'neutral' })}>
              Archive
            </DropdownItem>
          </Dropdown>
          <Button
            variant="secondary"
            onClick={() =>
              notify({ title: 'Saved', description: 'Your changes are in.', tone: 'success' })
            }
          >
            Toast
          </Button>
        </div>
      </Section>

      <Section title="Badges">
        <div className="flex flex-wrap gap-2">
          <Badge tone="neutral">Pending</Badge>
          <Badge tone="accent" dot>
            In progress
          </Badge>
          <Badge tone="warning">In review</Badge>
          <Badge tone="success">Completed</Badge>
          <Badge tone="danger">Overdue</Badge>
          <Badge tone="violet">On hold</Badge>
        </div>
      </Section>

      <Section title="Forms">
        <Card className="grid max-w-md gap-4">
          <Input label="Task title" placeholder="Write the launch brief" />
          <Input label="Email" type="email" hint="We never share it." placeholder="you@team.com" />
          <Input label="Due date" type="date" error="Pick a date in the future." />
        </Card>
      </Section>

      <Section title="People">
        <div className="flex items-center gap-4">
          <Avatar name="Maya Chen" />
          <AvatarGroup people={PEOPLE} />
        </div>
      </Section>

      <Section title="Empty state">
        <Card className="p-0">
          <EmptyState
            title="No tasks yet"
            description="Create your first task to get started."
            action={<Button size="sm">New task</Button>}
          />
        </Card>
      </Section>
    </div>
  );
}
