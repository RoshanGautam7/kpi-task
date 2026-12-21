import { useForm } from 'react-hook-form';
import { changePassword } from '@/api/auth';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';
import { toFormMessage } from '@/lib/formErrors';
import { SettingsCard } from './SettingsCard';

export function ChangePasswordCard() {
  const toast = useToast();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm();

  const onSubmit = async ({ currentPassword, newPassword }) => {
    try {
      await changePassword({ currentPassword, newPassword });
      reset();
      toast({
        title: 'Password changed',
        description: 'Your other devices were signed out.',
        tone: 'success',
      });
    } catch (error) {
      setError('root', { message: toFormMessage(error) });
    }
  };

  return (
    <SettingsCard
      title="Password"
      description="Changing your password signs out every other device."
    >
      <form onSubmit={handleSubmit(onSubmit)} className="grid max-w-sm gap-4" noValidate>
        <Alert>{errors.root?.message}</Alert>
        <Input
          label="Current password"
          type="password"
          autoComplete="current-password"
          error={errors.currentPassword?.message}
          {...register('currentPassword', { required: 'Enter your current password' })}
        />
        <Input
          label="New password"
          type="password"
          autoComplete="new-password"
          hint="At least 10 characters."
          error={errors.newPassword?.message}
          {...register('newPassword', {
            required: 'Choose a new password',
            minLength: { value: 10, message: 'Use at least 10 characters' },
          })}
        />
        <Button type="submit" loading={isSubmitting} className="justify-self-start">
          Update password
        </Button>
      </form>
    </SettingsCard>
  );
}
