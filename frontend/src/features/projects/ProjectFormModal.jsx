import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { createProject, updateProject } from '@/api/work';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/contexts/AuthContext';
import { PRIORITIES, PROJECT_STATUSES } from '@/features/work/constants';
import { useRefreshWork } from '@/features/work/hooks';
import { MemberPicker } from '@/features/work/MemberPicker';
import { toFormMessage } from '@/lib/formErrors';

function ProjectForm({ project, onDone, onCreated }) {
  const { user } = useAuth();
  const toast = useToast();
  const refresh = useRefreshWork();
  const original = project?.members.map((member) => member.id) ?? [];
  const [memberIds, setMemberIds] = useState(original);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    defaultValues: {
      name: project?.name ?? '',
      description: project?.description ?? '',
      status: project?.status ?? 'ACTIVE',
      priority: project?.priority ?? 'MEDIUM',
      startDate: project?.startDate ?? '',
      dueDate: project?.dueDate ?? '',
    },
  });

  const onSubmit = async (values) => {
    const body = {
      ...values,
      startDate: values.startDate || null,
      dueDate: values.dueDate || null,
      memberIds,
    };
    try {
      const saved = project ? await updateProject(project.id, body) : await createProject(body);
      toast({
        title: project ? 'Project saved' : 'Project created',
        description: saved.name,
        tone: 'success',
      });
      await refresh();
      onDone();
      if (!project) onCreated?.(saved);
    } catch (error) {
      setError('root', { message: error.errors?.[0]?.message ?? toFormMessage(error) });
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4" noValidate>
      <Alert>{errors.root?.message}</Alert>
      <Input
        label="Name"
        autoComplete="off"
        maxLength={200}
        error={errors.name?.message}
        {...register('name', { validate: (value) => value.trim() !== '' || 'Enter a name' })}
      />
      <Textarea label="Description" {...register('description')} />
      <div className="grid grid-cols-2 gap-3">
        <Select label="Status" options={PROJECT_STATUSES} {...register('status')} />
        <Select label="Priority" options={PRIORITIES} {...register('priority')} />
        <Input label="Start date" type="date" {...register('startDate')} />
        <Input
          label="Due date"
          type="date"
          max={project?.dueDate ?? undefined}
          hint={project?.dueDate ? 'To move it later, use Extend deadline.' : undefined}
          {...register('dueDate')}
        />
      </div>
      <MemberPicker
        label="Members"
        value={memberIds}
        onChange={setMemberIds}
        allowSelf={original.includes(user.id)}
      />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" loading={isSubmitting}>
          {project ? 'Save project' : 'Create project'}
        </Button>
      </div>
    </form>
  );
}

export function ProjectFormModal({ open, onClose, project, onCreated }) {
  return (
    <Modal
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title={project ? 'Edit project' : 'New project'}
    >
      {open && <ProjectForm project={project} onDone={onClose} onCreated={onCreated} />}
    </Modal>
  );
}
