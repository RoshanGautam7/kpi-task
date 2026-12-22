import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { MailX } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { lookupInvitation } from '@/api/auth';
import { AuthCard } from '@/components/auth/AuthCard';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { useAuth } from '@/contexts/AuthContext';
import { toFormMessage } from '@/lib/formErrors';
import { tokenFromHash } from '@/lib/urlToken';

export function AcceptInvitePage() {
  const { acceptInvitation } = useAuth();
  const navigate = useNavigate();
  const [token] = useState(tokenFromHash);
  // A missing token is decided up front, not with a setState inside the effect.
  const [state, setState] = useState(token ? 'loading' : 'invalid'); // loading | ready | invalid
  const [email, setEmail] = useState('');
  const started = useRef(false);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm();

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    lookupInvitation({ token }).then(
      (result) => {
        setEmail(result.email);
        setState('ready');
      },
      () => setState('invalid'),
    );
  }, [token]);

  const onSubmit = async ({ fullName, password }) => {
    try {
      await acceptInvitation({ token, fullName, password });
      navigate('/', { replace: true });
    } catch (error) {
      setError('root', { message: toFormMessage(error) });
    }
  };

  if (state === 'loading') {
    return (
      <AuthCard title="Join your team">
        <EmptyState title="Checking your invitation" description="One moment…" />
      </AuthCard>
    );
  }

  if (state === 'invalid') {
    return (
      <AuthCard
        title="Invitation not found"
        footer={
          <Link to="/login" className="text-accent font-medium hover:underline">
            Go to sign in
          </Link>
        }
      >
        <EmptyState
          icon={MailX}
          title="This invitation can't be used"
          description="It may have expired, been revoked, or already been accepted. Ask a teammate to send a new one."
        />
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Join your team" description="Finish setting up your account to get started.">
      <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4" noValidate>
        <Alert>{errors.root?.message}</Alert>
        <Input label="Email" type="email" value={email} readOnly disabled />
        <Input
          label="Full name"
          autoComplete="name"
          error={errors.fullName?.message}
          {...register('fullName', { required: 'Enter your name' })}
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
        <Button type="submit" loading={isSubmitting} className="mt-1 w-full">
          Create account
        </Button>
      </form>
    </AuthCard>
  );
}
