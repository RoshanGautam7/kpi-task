// Development only: the router leaves this page out of production builds.
import { MoreHorizontal, Plus, SquareKanban } from 'lucide-react';
import { Link } from 'react-router';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Avatar, AvatarGroup } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Drawer } from '@/components/ui/Drawer';
import { Dropdown, DropdownItem } from '@/components/ui/Dropdown';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Input } from '@/components/ui/Input';
import { DialogClose, Modal } from '@/components/ui/Modal';
import { Skeleton } from '@/components/ui/Skeleton';
import { Tabs } from '@/components/ui/Tabs';
import { useToast } from '@/components/ui/Toast';
import { Tooltip } from '@/components/ui/Tooltip';

const SWATCHES = [
  ['Canvas', 'bg-canvas'],
  ['Surface', 'bg-surface'],
  ['Sunken', 'bg-sunken'],
  ['Ink', 'bg-ink'],
  ['Muted', 'bg-muted'],
  ['Accent', 'bg-accent'],
  ['Success', 'bg-success'],
  ['Warning', 'bg-warning'],
  ['Danger', 'bg-danger'],
  ['Violet', 'bg-violet'],
  ['Teal', 'bg-teal'],
];

const PEOPLE = [
  'Ada Lovelace',
  'Grace Hopper',
  'Alan Turing',
  'Edsger Dijkstra',
  'Barbara Liskov',
].map((name) => ({ id: name, name }));

function Section({ title, children }) {
  return (
    <section className="grid gap-3">
      <h2 className="text-base font-semibold">{title}</h2>
      <Card className="flex flex-wrap items-center gap-3">{children}</Card>
    </section>
  );
}

export function StyleguidePage() {
  const notify = useToast();

  return (
    <div className="grid gap-8">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold">Styleguide</h1>
        <p className="text-muted">Design tokens and components, shown with sample content.</p>
      </div>

      <Card className="flex flex-wrap items-center justify-between gap-4">
        <div className="grid gap-1">
          <h2 className="text-base font-semibold">Sample project board</h2>
          <p className="text-muted">The full layout: sidebar, project header, views and board.</p>
        </div>
        <Link
          to="/styleguide/project"
          className="bg-accent text-accent-ink hover:bg-accent-hover inline-flex h-11 items-center gap-2 rounded-lg px-4 font-medium sm:h-9"
        >
          <SquareKanban className="size-4" aria-hidden="true" />
          Open sample project
        </Link>
      </Card>

      <Section title="Colour">
        {SWATCHES.map(([name, className]) => (
          <figure key={name} className="grid gap-1 text-xs">
            <span className={`border-line size-14 rounded-lg border ${className}`} />
            <figcaption className="text-muted">{name}</figcaption>
          </figure>
        ))}
      </Section>

      <Section title="Buttons">
        <Button>
          <Plus className="size-4" aria-hidden="true" />
          New task
        </Button>
        <Button variant="secondary">Secondary</Button>
        <Button variant="ghost">Ghost</Button>
        <Button variant="danger">Delete</Button>
        <Button loading>Saving</Button>
        <Button disabled>Disabled</Button>
        <Button size="sm" variant="secondary">
          Small
        </Button>
      </Section>

      <Section title="Fields">
        <div className="grid w-full gap-4 sm:grid-cols-2">
          <Input
            label="Project name"
            placeholder="Website relaunch"
            hint="Shown to project members."
          />
          <Input label="Due date" type="date" error="Due date is before the start date." />
        </div>
      </Section>

      <Section title="Badges and people">
        <Badge>Backlog</Badge>
        <Badge tone="accent" dot>
          In progress
        </Badge>
        <Badge tone="success" dot>
          Completed
        </Badge>
        <Badge tone="warning" dot>
          In review
        </Badge>
        <Badge tone="danger" dot>
          Blocked
        </Badge>
        <Avatar name="Ada Lovelace" />
        <AvatarGroup people={PEOPLE} max={3} />
      </Section>

      <Section title="Labels and progress">
        <Badge tone="violet">Design</Badge>
        <Badge tone="accent">Web</Badge>
        <Badge tone="teal">Content</Badge>
        <Badge tone="warning">Research</Badge>
        <ProgressBar label="Sample progress" value={3} max={5} className="w-40" />
        <ProgressBar label="Sample complete" value={5} max={5} className="w-40" />
      </Section>

      <Section title="Overlays">
        <Modal
          title="Archive project?"
          description="It becomes read-only until restored."
          trigger={<Button variant="secondary">Open dialog</Button>}
        >
          <div className="flex justify-end gap-2">
            <DialogClose asChild>
              <Button variant="ghost">Cancel</Button>
            </DialogClose>
            <DialogClose asChild>
              <Button onClick={() => notify({ tone: 'success', title: 'Sample confirmed' })}>
                Archive
              </Button>
            </DialogClose>
          </div>
        </Modal>
        <Drawer title="Task details" trigger={<Button variant="secondary">Open drawer</Button>}>
          <p className="text-muted">Task details will appear in a panel like this.</p>
        </Drawer>
        <Dropdown
          trigger={
            <Button variant="secondary" size="icon" aria-label="More actions">
              <MoreHorizontal className="size-4" aria-hidden="true" />
            </Button>
          }
        >
          <DropdownItem onSelect={() => notify({ title: 'Duplicate chosen' })}>
            Duplicate
          </DropdownItem>
          <DropdownItem onSelect={() => notify({ title: 'Move chosen' })}>Move</DropdownItem>
        </Dropdown>
        <Tooltip content="Extra context for pointer and keyboard users">
          <Button variant="ghost">Hover or focus</Button>
        </Tooltip>
        <Button
          variant="secondary"
          onClick={() =>
            notify({ tone: 'danger', title: 'Could not save', description: 'Try again shortly.' })
          }
        >
          Show toast
        </Button>
      </Section>

      <Section title="Tabs">
        <div className="w-full">
          <Tabs
            label="Sample views"
            items={[
              { value: 'list', label: 'List', content: <p className="text-muted">List view</p> },
              { value: 'board', label: 'Board', content: <p className="text-muted">Board view</p> },
            ]}
          />
        </div>
      </Section>

      <Section title="States">
        <div className="grid w-full gap-2">
          <Skeleton className="w-1/3" />
          <Skeleton className="w-full" />
          <Skeleton className="w-2/3" />
        </div>
        <EmptyState
          title="No tasks yet"
          description="Tasks you create appear here."
          className="w-full"
        />
        <div className="w-full">
          <ErrorState
            description="The list could not be loaded."
            onRetry={() => notify({ title: 'Retry chosen' })}
          />
        </div>
      </Section>
    </div>
  );
}
