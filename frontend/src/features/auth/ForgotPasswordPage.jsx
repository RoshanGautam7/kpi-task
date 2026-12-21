import { useForm } from 'react-hook-form';
import { MailCheck } from 'lucide-react';
import { Link } from 'react-router';
import { forgotPassword } from '@/api/auth';
import { AuthCard } from '@/components/auth/AuthCard';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { toFormMessage } from '@/lib/formErrors';

export function ForgotPasswordPage() {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting, isSubmitSuccessful },
  } = useForm();

  const onSubmit = async ({ email }) => {
    try {
      await forgotPassword({ email });
    } catch (error) {
      setError('root', { message: toFormMessage(error) });
    }
  };

  if (isSubmitSuccessful && !errors.root) {
    return (
      <AuthCard
        title="Check your email"
        footer={
          <Link to="/login" className="text-accent font-medium hover:underline">
            Back to sign in
          </Link>
        }
      >
        <EmptyState
          icon={MailCheck}
          title="Reset link sent"
          description="If that email belongs to an account, a link to reset the password is on its way. It expires soon, so use it promptly."
        />
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Reset your password"
      description="Enter your email and we'll send you a link to set a new password."
      footer={
        <Link to="/login" className="text-accent font-medium hover:underline">
          Back to sign in
        </Link>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4" noValidate>
        <Alert>{errors.root?.message}</Alert>
        <Input
          label="Email"
          type="email"
          autoComplete="email"
          error={errors.email?.message}
          {...register('email', { required: 'Enter your email address' })}
        />
        <Button type="submit" loading={isSubmitting} className="mt-1 w-full">
          Send reset link
        </Button>
      </form>
    </AuthCard>
  );
}
