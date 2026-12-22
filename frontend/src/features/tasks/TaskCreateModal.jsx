import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useQuery } from '@tanstack/react-query';
import { createTask, listProjects } from '@/api/work';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/contexts/AuthContext';
import { PRIORITIES } from '@/features/work/constants';
import { useRefreshWork } from '@/features/work/hooks';
import { MemberPicker } from '@/features/work/MemberPicker';
import { toFormMessage } from '@/lib/formErrors';

function CreateForm({ projectId, onDone }) {
  const { user } = useAuth();
  const toast = useToast();
  const refresh = useRefreshWork();
  const [assigneeIds, setAssigneeIds] = useState([user.id]);
  const projects = useQuery({
    queryKey: ['projects', 'options'],
    queryFn: () => listProjects({ pageSize: 100, sort: 'name' }),
    enabled: !projectId,
  });
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: { priority: 'MEDIUM', projectId: '' } });

  const onSubmit = async (values) => {
    try {
      await createTask({
        ...values,
        projectId: projectId ?? (values.projectId || null),
        dueDate: values.dueDate || null,
        assigneeIds,
      });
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
      <MemberPicker label="Assignees" value={assigneeIds} onChange={setAssigneeIds} />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" loading={isSubmitting}>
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
