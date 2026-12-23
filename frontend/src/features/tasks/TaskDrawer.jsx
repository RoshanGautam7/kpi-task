import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, ArchiveRestore, Plus, Trash2 } from 'lucide-react';
import * as api from '@/api/work';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Drawer } from '@/components/ui/Drawer';
import { ErrorState } from '@/components/ui/ErrorState';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Skeleton } from '@/components/ui/Skeleton';
import { Textarea } from '@/components/ui/Textarea';
import { useAuth } from '@/contexts/AuthContext';
import { formatDateTime } from '@/lib/dates';
import { ActivityList } from '@/features/work/ActivityList';
import { isClosed, PRIORITIES, TASK_STATUSES } from '@/features/work/constants';
import { ConfirmDelete } from '@/features/work/ConfirmDelete';
import { DeadlineHistory, ExtendDeadline } from '@/features/work/Deadlines';
import { useProject, useWorkMutation } from '@/features/work/hooks';
import { MemberPicker } from '@/features/work/MemberPicker';
import { TaskFiles } from './TaskFiles';

const Section = ({ title, children }) => (
  <section className="border-line grid gap-3 border-t pt-4">
    <h3 className="font-semibold">{title}</h3>
    {children}
  </section>
);

function TaskDetail({ task, onDeleted }) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [description, setDescription] = useState(null);
  const [item, setItem] = useState('');
  const [comment, setComment] = useState('');
  const project = useProject(task.project?.id);
  const remove = useWorkMutation(() => api.deleteTask(task.id), {
    failed: 'Could not delete the task',
    deletes: task.id,
    onSuccess: onDeleted,
  });

  // Each change returns the whole task, which replaces what is on screen.
  const save = useWorkMutation((change) => change(task.id), {
    onSuccess: (updated) => queryClient.setQueryData(['tasks', 'detail', task.id], updated),
  });
  const patch = (body) => save.mutate((id) => api.updateTask(id, body));
  const frozen = task.archived || Boolean(task.project?.archived);
  const mine = task.assignees.some((person) => person.id === user.id);

  const addItem = (event) => {
    event.preventDefault();
    if (!item.trim()) return;
    save.mutate((id) => api.addChecklistItem(id, item), { onSuccess: () => setItem('') });
  };
  const addComment = (event) => {
    event.preventDefault();
    if (!comment.trim()) return;
    save.mutate((id) => api.addComment(id, comment), { onSuccess: () => setComment('') });
  };

  return (
    <div className="grid grid-cols-1 gap-4">
      <p className="text-muted text-xs">
        #{task.number} · {task.project?.name ?? 'Personal task'} · created by{' '}
        {task.createdBy.fullName}
        {task.completedAt && ` · completed ${formatDateTime(task.completedAt)}`}
      </p>
      {frozen && (
        <p role="status" className="bg-sunken text-muted rounded-lg px-3 py-2">
          {task.archived
            ? 'This task is archived. Restore it to make changes.'
            : 'Its project is archived. Restore the project to make changes.'}
        </p>
      )}

      <fieldset disabled={frozen} className="grid min-w-0 grid-cols-1 gap-4">
        <Input
          key={`title-${task.title}`}
          label="Title"
          defaultValue={task.title}
          maxLength={200}
          onBlur={(event) => {
            const title = event.target.value.trim();
            if (title && title !== task.title) patch({ title });
          }}
        />
        <div className="grid gap-3 sm:grid-cols-3">
          <Select
            label="Status"
            options={TASK_STATUSES}
            value={task.status}
            onChange={(event) => patch({ status: event.target.value })}
          />
          <Select
            label="Priority"
            options={PRIORITIES}
            value={task.priority}
            onChange={(event) => patch({ priority: event.target.value })}
          />
          {/* Saved on leaving the field: a date input reports half-typed years. */}
          <Input
            key={`due-${task.dueDate}`}
            label="Due date"
            type="date"
            defaultValue={task.dueDate ?? ''}
            // Later dates go through "Extend deadline", which records the reason.
            max={task.dueDate ?? undefined}
            onBlur={(event) => {
              const input = event.target;
              const dueDate = input.value || null;
              if (dueDate === task.dueDate) return;
              save.mutate((id) => api.updateTask(id, { dueDate }), {
                onError: () => {
                  input.value = task.dueDate ?? '';
                },
              });
            }}
          />
        </div>
        {task.dueDate && !isClosed(task) && !frozen && mine && (
          <p className="text-muted text-xs">A teammate has to extend the deadline on your task.</p>
        )}
        {task.dueDate && !isClosed(task) && !frozen && !mine && (
          <ExtendDeadline
            current={task.dueDate}
            saving={save.isPending}
            onExtend={(body, done) =>
              save.mutate((id) => api.extendTask(id, body), { onSuccess: done })
            }
          />
        )}
        {task.extensions.length > 0 && <DeadlineHistory extensions={task.extensions} />}
        <Textarea
          label="Description"
          rows={4}
          value={description ?? task.description}
          onChange={(event) => setDescription(event.target.value)}
        />
        {description !== null && description.trim() !== task.description && (
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setDescription(null)}>
              Discard
            </Button>
            <Button
              size="sm"
              onClick={() =>
                save.mutate((id) => api.updateTask(id, { description }), {
                  onSuccess: () => setDescription(null),
                })
              }
            >
              Save description
            </Button>
          </div>
        )}
        <MemberPicker
          label="Assignees"
          value={task.assignees.map((person) => person.id)}
          only={task.project ? (project.data?.members.map((member) => member.id) ?? []) : undefined}
          disabled={save.isPending}
          onChange={(assigneeIds) => patch({ assigneeIds })}
        />
      </fieldset>

      <Section title={`Checklist (${task.checklist.done}/${task.checklist.total})`}>
        <ul className="grid gap-1">
          {task.checklistItems.map((entry) => (
            <li key={entry.id} className="flex items-center gap-2">
              <label className="flex min-h-10 min-w-0 flex-1 items-center gap-3 sm:min-h-8">
                <input
                  type="checkbox"
                  className="accent-accent size-4 shrink-0"
                  checked={entry.done}
                  disabled={frozen}
                  onChange={() =>
                    save.mutate((id) =>
                      api.updateChecklistItem(id, entry.id, { done: !entry.done }),
                    )
                  }
                />
                <span className={entry.done ? 'text-muted line-through' : 'break-words'}>
                  {entry.title}
                </span>
              </label>
              {!frozen && (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Delete ${entry.title}`}
                  onClick={() => save.mutate((id) => api.removeChecklistItem(id, entry.id))}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </Button>
              )}
            </li>
          ))}
        </ul>
        {!frozen && (
          <form onSubmit={addItem} className="flex items-end gap-2">
            <div className="flex-1">
              <Input
                label="New checklist item"
                value={item}
                maxLength={200}
                onChange={(event) => setItem(event.target.value)}
              />
            </div>
            <Button type="submit" variant="secondary">
              <Plus className="size-4" aria-hidden="true" />
              Add
            </Button>
          </form>
        )}
      </Section>

      <Section title={`Files (${task.attachments.length})`}>
        <TaskFiles task={task} save={save.mutate} busy={save.isPending} frozen={frozen} />
      </Section>

      <Section title={`Comments (${task.comments.length})`}>
        <ul className="grid gap-3">
          {task.comments.map((entry) => (
            <li key={entry.id} className="flex gap-3">
              <Avatar
                name={entry.author.fullName}
                src={entry.author.avatarUrl}
                className="size-7"
              />
              <div className="min-w-0 flex-1">
                <p className="text-muted text-xs">
                  <span className="text-ink font-medium">{entry.author.fullName}</span>{' '}
                  {formatDateTime(entry.createdAt)}
                </p>
                <p className="break-words whitespace-pre-wrap">{entry.body}</p>
              </div>
              {entry.mine && !frozen && (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Delete your comment"
                  onClick={() => save.mutate((id) => api.removeComment(id, entry.id))}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </Button>
              )}
            </li>
          ))}
        </ul>
        {!frozen && (
          <form onSubmit={addComment} className="grid justify-items-end gap-2">
            <div className="w-full">
              <Textarea
                label="Add a comment"
                rows={2}
                maxLength={5000}
                value={comment}
                onChange={(event) => setComment(event.target.value)}
              />
            </div>
            <Button type="submit" size="sm" variant="secondary" disabled={!comment.trim()}>
              Comment
            </Button>
          </form>
        )}
      </Section>

      <Section title="History">
        <ActivityList entries={task.activity} within="task" />
      </Section>

      {!task.project?.archived && (
        <div className="border-line flex flex-wrap justify-between gap-2 border-t pt-4">
          <Button
            variant="secondary"
            onClick={() => save.mutate((id) => api.setTaskArchived(id, !task.archived))}
          >
            {task.archived ? (
              <ArchiveRestore className="size-4" aria-hidden="true" />
            ) : (
              <Archive className="size-4" aria-hidden="true" />
            )}
            {task.archived ? 'Restore task' : 'Archive task'}
          </Button>
          <ConfirmDelete
            label="Delete task"
            warning="This deletes the task with its checklist, comments, files and history. It cannot be undone."
            loading={remove.isPending}
            onConfirm={() => remove.mutate()}
          />
        </div>
      )}
    </div>
  );
}

export function TaskDrawer({ taskId, onClose }) {
  const task = useQuery({
    queryKey: ['tasks', 'detail', taskId],
    queryFn: () => api.getTask(taskId),
    enabled: Boolean(taskId),
  });

  return (
    <Drawer
      open={Boolean(taskId)}
      onOpenChange={(open) => !open && onClose()}
      title={task.data?.title ?? 'Task'}
      className="w-[min(36rem,100vw)]"
    >
      {task.isPending ? (
        <div className="grid gap-3">
          <Skeleton className="h-10" />
          <Skeleton className="h-24" />
        </div>
      ) : task.isError ? (
        <ErrorState title="This task is not available" onRetry={task.refetch} />
      ) : (
        <TaskDetail key={task.data.id} task={task.data} onDeleted={onClose} />
      )}
    </Drawer>
  );
}
