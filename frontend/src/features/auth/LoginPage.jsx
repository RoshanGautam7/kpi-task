import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router';
import { AuthCard } from '@/components/auth/AuthCard';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useAuth } from '@/contexts/AuthContext';
import { toFormMessage } from '@/lib/formErrors';

export function LoginPage() {
  const { login, setupRequired } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname ?? '/';

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm();

  const onSubmit = async ({ email, password }) => {
    try {
      await login(email, password);
      navigate(from, { replace: true });
    } catch (error) {
      setError('root', { message: toFormMessage(error, 'Email or password is incorrect.') });
    }
  };

  return (
    <AuthCard
      title="Welcome back"
      description="Sign in to your team workspace."
      footer={
        setupRequired ? (
          <>
            Setting up your team?{' '}
            <Link to="/setup" className="text-accent font-medium hover:underline">
              Create the first account
            </Link>
          </>
        ) : null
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
        <div className="grid gap-1.5">
          <Input
            label="Password"
            type="password"
            autoComplete="current-password"
            error={errors.password?.message}
            {...register('password', { required: 'Enter your password' })}
          />
          <Link
            to="/forgot-password"
            className="text-muted hover:text-ink justify-self-end text-xs"
          >
            Forgot password?
          </Link>
        </div>
        <Button type="submit" loading={isSubmitting} className="mt-1 w-full">
          Sign in
        </Button>
      </form>
    </AuthCard>
  );
}
