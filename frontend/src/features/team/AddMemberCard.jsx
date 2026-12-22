import { useForm } from 'react-hook-form';
import { useQueryClient } from '@tanstack/react-query';
import { UserPlus } from 'lucide-react';
import { addMember } from '@/api/auth';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { useToast } from '@/components/ui/Toast';
import { SettingsCard } from '@/features/account/SettingsCard';
import { toFormMessage } from '@/lib/formErrors';

const FIELDS = ['fullName', 'username', 'email', 'password'];

export function AddMemberCard() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm();

  const onSubmit = async (values) => {
    try {
      await addMember(values);
      reset();
      toast({ title: 'Member added', description: values.fullName, tone: 'success' });
      queryClient.invalidateQueries({ queryKey: ['team'] });
    } catch (error) {
      // The server names the fields it rejects, such as a username already in use.
      const rejected = (error.errors ?? []).filter(({ field }) =>
        FIELDS.includes(field?.replace('body.', '')),
      );
      for (const { field, message } of rejected) {
        setError(field.replace('body.', ''), { message });
      }
      if (rejected.length === 0) setError('root', { message: toFormMessage(error) });
    }
  };

  return (
    <SettingsCard
      title="Add a member"
      description="Give them these sign-in details. They can change the password on their Account page."
    >
      <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4" noValidate>
        <Alert>{errors.root?.message}</Alert>
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <Input
            label="Full name"
            autoComplete="off"
            error={errors.fullName?.message}
            {...register('fullName', { required: 'Enter their name' })}
          />
          <Input
            label="Username"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            error={errors.username?.message}
            {...register('username', {
              required: 'Choose a username',
              pattern: {
                value: /^[a-z0-9._-]{3,30}$/i,
                message: 'Use 3 to 30 letters, numbers, dots, dashes or underscores',
              },
            })}
          />
          <Input
            label="Email"
            type="email"
            autoComplete="off"
            error={errors.email?.message}
            {...register('email', { required: 'Enter their email address' })}
          />
          <PasswordInput
            label="Password"
            autoComplete="new-password"
            hint="At least 10 characters."
            error={errors.password?.message}
            {...register('password', {
              required: 'Choose a password',
              minLength: { value: 10, message: 'Use at least 10 characters' },
            })}
          />
        </div>
        <Button type="submit" loading={isSubmitting} className="justify-self-start">
          <UserPlus className="size-4" aria-hidden="true" />
          Add member
        </Button>
      </form>
    </SettingsCard>
  );
}
