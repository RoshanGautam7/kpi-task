import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { createTask, listProjects, uploadFile } from '@/api/work';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { useToast } from '@/components/ui/Toast';
import { PRIORITIES } from '@/features/work/constants';
import { FilePicker } from '@/features/work/FilePicker';
import { fileProblem, formatSize } from '@/features/work/files';
import { useProject, useRefreshWork } from '@/features/work/hooks';
import { MemberPicker } from '@/features/work/MemberPicker';
import { toFormMessage } from '@/lib/formErrors';
import { ChecklistDraft } from './ChecklistDraft';

function CreateForm({ projectId, onDone }) {
  const toast = useToast();
  const refresh = useRefreshWork();
  const [assigneeIds, setAssigneeIds] = useState([]);
  const [checklist, setChecklist] = useState([]);
  const [files, setFiles] = useState([]);
  const projects = useQuery({
    queryKey: ['projects', 'options'],
    queryFn: () => listProjects({ pageSize: 100, sort: 'name' }),
    enabled: !projectId,
  });
  const {
    control,
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: { priority: 'MEDIUM', projectId: '' } });
  const picked = useWatch({ control, name: 'projectId' });
  const chosenId = projectId ?? (picked || null);
  const chosen = useProject(chosenId);
  // A project task can only go to people on that project.
  const only = chosenId ? (chosen.data?.members.map((member) => member.id) ?? []) : undefined;
  const assignees = only ? assigneeIds.filter((id) => only.includes(id)) : assigneeIds;

  const addFiles = (chosen) => {
    for (const file of chosen) {
      const problem = fileProblem(file);
      if (problem) {
        toast({ title: `${file.name} was not added`, description: problem, tone: 'danger' });
      }
    }
    setFiles((current) => [...current, ...chosen.filter((file) => !fileProblem(file))]);
  };

  // The task exists by now, so a file that fails is reported rather than retried.
  const attach = async (taskId) => {
    for (const file of files) {
      try {
        await uploadFile(taskId, file);
      } catch (error) {
        toast({
          title: `${file.name} was not uploaded`,
          description: error.errors?.[0]?.message ?? toFormMessage(error),
          tone: 'danger',
        });
      }
    }
  };

  const onSubmit = async (values) => {
    try {
      const task = await createTask({
        ...values,
        projectId: chosenId,
        dueDate: values.dueDate || null,
        assigneeIds: assignees,
        checklist,
      });
      await attach(task.id);
      toast({ title: 'Task created', description: values.title, tone: 'success' });
      await refresh();
      onDone();
    } catch (error) {
      setError('root', { message: error.errors?.[0]?.message ?? toFormMessage(error) });
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4" noValidate>
      <Alert>{errors.root?.message}</Alert>
      <Input
        label="Title"
        autoComplete="off"
        maxLength={200}
        error={errors.title?.message}
        {...register('title', { validate: (value) => value.trim() !== '' || 'Enter a title' })}
      />
      <Textarea label="Description" {...register('description')} />
      {!projectId && (
        <Select
          label="Project"
          options={[
            { value: '', label: 'No project (personal)' },
            ...(projects.data?.items ?? []).map((p) => ({ value: p.id, label: p.name })),
          ]}
          {...register('projectId')}
        />
      )}
      <div className="grid grid-cols-2 gap-3">
        <Select label="Priority" options={PRIORITIES} {...register('priority')} />
        <Input label="Due date" type="date" {...register('dueDate')} />
      </div>
      <MemberPicker
        label="Assignees"
        value={assignees}
        onChange={setAssigneeIds}
        only={only}
        hint={chosenId ? null : 'Leave everyone unticked to keep it as your own to-do.'}
      />
      <ChecklistDraft items={checklist} onChange={setChecklist} />
      <div className="grid grid-cols-1 gap-2">
        <p className="text-[13px] font-medium">Files</p>
        {files.length > 0 && (
          <ul className="grid grid-cols-1 gap-1">
            {files.map((file, index) => (
              <li key={`${index}-${file.name}`} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate">
                  {file.name} <span className="text-muted text-xs">{formatSize(file.size)}</span>
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove ${file.name}`}
                  onClick={() => setFiles(files.filter((_, other) => other !== index))}
                >
                  <X className="size-4" aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        )}
        <FilePicker onPick={addFiles} />
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" loading={isSubmitting} disabled={Boolean(chosenId) && !chosen.data}>
          Create task
        </Button>
      </div>
    </form>
  );
}

export function TaskCreateModal({ open, onClose, projectId }) {
  return (
    <Modal open={open} onOpenChange={(next) => !next && onClose()} title="New task">
      {open && <CreateForm projectId={projectId} onDone={onClose} />}
    </Modal>
  );
}
