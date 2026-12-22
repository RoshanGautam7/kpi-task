import { useForm } from 'react-hook-form';
import { useLocation, useNavigate } from 'react-router';
import { AuthCard } from '@/components/auth/AuthCard';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { useAuth } from '@/contexts/AuthContext';
import { toFormMessage } from '@/lib/formErrors';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname ?? '/';

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm();

  const onSubmit = async ({ identifier, password }) => {
    try {
      await login(identifier, password);
      navigate(from, { replace: true });
    } catch (error) {
      setError('root', { message: toFormMessage(error, 'The sign-in details are incorrect.') });
    }
  };

  return (
    <AuthCard title="Welcome back" description="Sign in to your team workspace.">
      <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4" noValidate>
        <Alert>{errors.root?.message}</Alert>
        <Input
          label="Email or username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          error={errors.identifier?.message}
          {...register('identifier', { required: 'Enter your email or username' })}
        />
        <PasswordInput
          label="Password"
          autoComplete="current-password"
          hint="Forgot it? Ask a teammate to set a new one."
          error={errors.password?.message}
          {...register('password', { required: 'Enter your password' })}
        />
        <Button type="submit" loading={isSubmitting} className="mt-1 w-full">
          Sign in
        </Button>
      </form>
    </AuthCard>
  );
}
