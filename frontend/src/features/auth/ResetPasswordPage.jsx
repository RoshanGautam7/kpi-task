import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { ShieldCheck } from 'lucide-react';
import { Link } from 'react-router';
import { resetPassword } from '@/api/auth';
import { AuthCard } from '@/components/auth/AuthCard';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { toFormMessage } from '@/lib/formErrors';
import { tokenFromHash } from '@/lib/urlToken';

export function ResetPasswordPage() {
  const [token] = useState(tokenFromHash);
  const [done, setDone] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm();

  const onSubmit = async ({ password }) => {
    try {
      await resetPassword({ token, password });
      setDone(true);
    } catch (error) {
      setError('root', {
        message: toFormMessage(error, 'This reset link is invalid or has expired.'),
      });
    }
  };

  if (!token) {
    return (
      <AuthCard
        title="Reset your password"
        footer={
          <Link to="/forgot-password" className="text-accent font-medium hover:underline">
            Request a new link
          </Link>
        }
      >
        <Alert>This reset link is missing its token. Request a new one to continue.</Alert>
      </AuthCard>
    );
  }

  if (done) {
    return (
      <AuthCard
        title="Password updated"
        footer={
          <Link to="/login" className="text-accent font-medium hover:underline">
            Go to sign in
          </Link>
        }
      >
        <EmptyState
          icon={ShieldCheck}
          title="You're all set"
          description="Your password has been changed and other sessions were signed out. Sign in with your new password."
        />
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Choose a new password" description="Set a new password for your account.">
      <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4" noValidate>
        <Alert>{errors.root?.message}</Alert>
        <Input
          label="New password"
          type="password"
          autoComplete="new-password"
          hint="At least 10 characters."
          error={errors.password?.message}
          {...register('password', {
            required: 'Choose a password',
            minLength: { value: 10, message: 'Use at least 10 characters' },
          })}
        />
        <Button type="submit" loading={isSubmitting} className="mt-1 w-full">
          Update password
        </Button>
      </form>
    </AuthCard>
  );
}
