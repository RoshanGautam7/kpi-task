import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { registerFirstMember } from '@/api/auth';
import { AuthCard } from '@/components/auth/AuthCard';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useAuth } from '@/contexts/AuthContext';
import { toFormMessage } from '@/lib/formErrors';

// The first person to arrive creates the founding account; everyone after them
// joins by invitation. Once that account exists, registration closes.
export function SetupPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm();

  const onSubmit = async ({ fullName, email, password }) => {
    try {
      await registerFirstMember({ fullName, email, password });
      await login(email, password); // start the session straight away
      navigate('/', { replace: true });
    } catch (error) {
      setError('root', { message: toFormMessage(error) });
    }
  };

  return (
    <AuthCard
      title="Set up your team"
      description="Create the first account. You can invite the rest of your team once you're in."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="text-accent font-medium hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4" noValidate>
        <Alert>{errors.root?.message}</Alert>
        <Input
          label="Full name"
          autoComplete="name"
          error={errors.fullName?.message}
          {...register('fullName', { required: 'Enter your name' })}
        />
        <Input
          label="Email"
          type="email"
          autoComplete="email"
          error={errors.email?.message}
          {...register('email', { required: 'Enter your email address' })}
        />
        <Input
          label="Password"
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
          Create account
        </Button>
      </form>
    </AuthCard>
  );
}
