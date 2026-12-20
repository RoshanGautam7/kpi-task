// Development only: the router leaves this page out of production builds.
import { useState } from 'react';
import {
  Bell,
  CircleCheck,
  FolderKanban,
  House,
  Palette,
  Settings,
  SquareStack,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Drawer } from '@/components/ui/Drawer';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Tabs } from '@/components/ui/Tabs';
import { useToast } from '@/components/ui/Toast';
import { Board } from '@/features/board/components/Board';
import { BoardToolbar } from '@/features/board/components/BoardToolbar';
import { TaskCard } from '@/features/board/components/TaskCard';
import { GROUPINGS, STATUSES } from '@/features/board/constants';
import { ProjectHeader } from '@/features/projects/components/ProjectHeader';
import { PROJECT_VIEWS } from '@/features/projects/views';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import {
  SAMPLE_PROJECT,
  SAMPLE_TASKS,
  SAMPLE_TODAY,
  SAMPLE_WORKSPACE,
} from './sample/sampleProject';

const WORKSPACE_NAV = [
  {
    items: [
      ['Home', House],
      ['My tasks', CircleCheck],
      ['Notifications', Bell],
    ],
  },
  {
    title: 'Workspace',
    items: [
      ['Projects', FolderKanban],
      ['Team', Users],
      ['Settings', Settings],
    ],
  },
];

function BoardView() {
  const notify = useToast();
  const [groupBy, setGroupBy] = useState('status');
  const [hidden, setHidden] = useState(() => new Set());
  const [priorities, setPriorities] = useState(() => new Set());
  const [selected, setSelected] = useState(null);
  const [sharing, setSharing] = useState(false);

  // No selection means no filter.
  const tasks = SAMPLE_TASKS.filter((task) => !priorities.size || priorities.has(task.priority));

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setSharing(false);
      notify({ tone: 'success', title: 'Link copied' });
    } catch {
      notify({ tone: 'danger', title: 'Could not copy', description: 'Select and copy the link.' });
    }
  }

  return (
    <div className="grid grid-cols-1 gap-4">
      <BoardToolbar
        groupBy={groupBy}
        onGroupByChange={setGroupBy}
        hidden={hidden}
        onHiddenChange={setHidden}
        priorities={priorities}
        onPrioritiesChange={setPriorities}
        onShare={() => setSharing(true)}
      />
      <Board
        grouping={GROUPINGS.find((item) => item.value === groupBy)}
        tasks={tasks}
        today={SAMPLE_TODAY}
        hidden={hidden}
        onOpen={setSelected}
      />

      <Drawer
        title="Task details"
        description={
          selected && `Status: ${STATUSES.find((item) => item.value === selected.status).label}`
        }
        open={Boolean(selected)}
        onOpenChange={(open) => !open && setSelected(null)}
      >
        {selected && <TaskCard task={selected} today={SAMPLE_TODAY} />}
      </Drawer>

      <Modal
        title="Share this view"
        description="Sample dialog. Access control arrives with projects."
        open={sharing}
        onOpenChange={setSharing}
      >
        <Input
          label="Page link"
          readOnly
          value={window.location.href}
          onFocus={(event) => event.target.select()}
        />
        <Button onClick={copyLink} className="self-end">
          Copy link
        </Button>
      </Modal>
    </div>
  );
}

export function SampleProjectPage() {
  const [section, setSection] = useState('Projects');

  const sections = [
    ...WORKSPACE_NAV.map(({ title, items }) => ({
      title,
      items: items.map(([label, icon]) => ({
        label,
        icon,
        active: section === label,
        onSelect: () => setSection(label),
      })),
    })),
    { title: 'Design', items: [{ to: '/styleguide', label: 'Back to styleguide', icon: Palette }] },
  ];

  return (
    <DashboardLayout sections={sections} workspace={SAMPLE_WORKSPACE} wide account={false}>
      {section === 'Projects' ? (
        <div className="grid grid-cols-1 gap-5">
          <ProjectHeader {...SAMPLE_PROJECT} />
          <Tabs
            label="Project views"
            defaultValue="board"
            items={PROJECT_VIEWS.map((view) => ({
              ...view,
              content:
                view.value === 'board' ? (
                  <BoardView />
                ) : (
                  <EmptyState
                    icon={view.icon}
                    title={`${view.label} is not designed yet`}
                    description="The Board tab shows the current visual direction."
                  />
                ),
            }))}
          />
        </div>
      ) : (
        <EmptyState
          icon={SquareStack}
          title={`${section} is not designed yet`}
          description="Choose Projects to return to the sample board."
        />
      )}
    </DashboardLayout>
  );
}
