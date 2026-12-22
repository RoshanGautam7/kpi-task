import { useForm } from 'react-hook-form';
import { setMemberPassword } from '@/api/auth';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { useToast } from '@/components/ui/Toast';
import { toFormMessage } from '@/lib/formErrors';

export function SetPasswordForm({ member, onDone }) {
  const toast = useToast();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm();

  const onSubmit = async ({ password }) => {
    try {
      await setMemberPassword(member.id, { password });
      toast({ title: 'Password set', description: member.fullName, tone: 'success' });
      onDone();
    } catch (error) {
      setError('root', { message: error.errors?.[0]?.message ?? toFormMessage(error) });
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4" noValidate>
      <Alert>{errors.root?.message}</Alert>
      <PasswordInput
        label="New password"
        autoComplete="new-password"
        hint="At least 10 characters."
        error={errors.password?.message}
        {...register('password', {
          required: 'Choose a password',
          minLength: { value: 10, message: 'Use at least 10 characters' },
        })}
      />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" loading={isSubmitting}>
          Set password
        </Button>
      </div>
    </form>
  );
}
