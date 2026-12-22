import { useState } from 'react';
import { FolderKanban, Plus } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { listProjects } from '@/api/work';
import { PageHeader } from '@/components/layout/PageHeader';
import { AvatarGroup } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Skeleton } from '@/components/ui/Skeleton';
import { PRIORITIES, PROJECT_STATUSES } from '@/features/work/constants';
import { usePaged } from '@/features/work/hooks';
import { DueDate, LoadMore, OptionBadge, Progress, Segmented } from '@/features/work/parts';
import { useDebounced } from '@/lib/useDebounced';
import { ProjectFormModal } from './ProjectFormModal';

const SHOWN = [
  { value: 'false', label: 'Current' },
  { value: 'true', label: 'Archived' },
];
const SORTS = [
  { value: 'updated', label: 'Recently updated' },
  { value: 'due', label: 'Due date' },
  { value: 'priority', label: 'Priority' },
  { value: 'name', label: 'Name' },
];

export const people = (members) =>
  members.map((member) => ({ id: member.id, name: member.fullName, src: member.avatarUrl }));

function ProjectCard({ project }) {
  return (
    <li>
      <Card className="hover:border-line-strong relative grid h-full grid-cols-1 content-start gap-3 transition-colors">
        <div className="grid gap-1">
          <h2 className="text-base font-semibold break-words">
            {/* The link covers the card, so the whole card is clickable. */}
            <Link to={`/projects/${project.id}`} className="after:absolute after:inset-0">
              {project.name}
            </Link>
          </h2>
          {project.description && <p className="text-muted line-clamp-2">{project.description}</p>}
        </div>
        <div className="text-muted flex flex-wrap items-center gap-2 text-xs">
          <OptionBadge options={PROJECT_STATUSES} value={project.status} prefix="Status" />
          <OptionBadge options={PRIORITIES} value={project.priority} prefix="Priority" />
          <DueDate day={project.dueDate} closed={project.status === 'COMPLETED'} />
        </div>
        <Progress progress={project.progress} label={`Progress of ${project.name}`} />
        <AvatarGroup people={people(project.members)} />
      </Card>
    </li>
  );
}

export function ProjectsPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [archived, setArchived] = useState('false');
  const [sort, setSort] = useState('updated');
  const [creating, setCreating] = useState(false);
  const term = useDebounced(search.trim());
  const projects = usePaged(['projects', 'list'], listProjects, {
    search: term,
    status,
    archived,
    sort,
  });
  const filtered = Boolean(term || status);

  return (
    <>
      <PageHeader
        title="Projects"
        description="Create and manage team projects."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus className="size-4" aria-hidden="true" />
            New project
          </Button>
        }
      />

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Segmented label="Show" options={SHOWN} value={archived} onChange={setArchived} />
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <div className="col-span-2 sm:w-52">
            <Input
              label="Search projects"
              hideLabel
              type="search"
              placeholder="Search projects"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <Select
            label="Status"
            hideLabel
            options={[{ value: '', label: 'Any status' }, ...PROJECT_STATUSES]}
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          />
          <Select
            label="Sort by"
            hideLabel
            options={SORTS}
            value={sort}
            onChange={(event) => setSort(event.target.value)}
          />
        </div>
      </div>

      {projects.isPending ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <Skeleton className="h-44" />
          <Skeleton className="h-44" />
        </div>
      ) : projects.isError ? (
        <ErrorState onRetry={projects.refetch} />
      ) : projects.items.length === 0 ? (
        <Card className="p-0">
          <EmptyState
            icon={FolderKanban}
            title={filtered ? 'No matching projects' : 'No projects yet'}
            description={
              filtered
                ? 'Try a different search or status.'
                : archived === 'true'
                  ? 'Archived projects appear here.'
                  : 'Create a project to organise the team’s work.'
            }
          />
        </Card>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {projects.items.map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </ul>
      )}
      <LoadMore list={projects} />

      <ProjectFormModal
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(project) => navigate(`/projects/${project.id}`)}
      />
    </>
  );
}
