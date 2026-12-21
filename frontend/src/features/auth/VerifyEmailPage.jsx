import { useEffect, useRef, useState } from 'react';
import { CircleCheck, CircleX, LoaderCircle } from 'lucide-react';
import { Link } from 'react-router';
import { verifyEmail } from '@/api/auth';
import { AuthCard } from '@/components/auth/AuthCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { tokenFromHash } from '@/lib/urlToken';

export function VerifyEmailPage() {
  const [token] = useState(tokenFromHash);
  // A missing token is decided up front, not with a setState inside the effect.
  const [state, setState] = useState(token ? 'verifying' : 'error'); // verifying | success | error
  const started = useRef(false);

  useEffect(() => {
    if (!token || started.current) return; // StrictMode double-invoke guard
    started.current = true;
    verifyEmail({ token }).then(
      () => setState('success'),
      () => setState('error'),
    );
  }, [token]);

  if (state === 'verifying') {
    return (
      <AuthCard title="Verifying your email">
        <EmptyState
          icon={() => <LoaderCircle className="size-5 animate-spin" aria-hidden="true" />}
          title="One moment"
          description="We're confirming your email address."
        />
      </AuthCard>
    );
  }

  if (state === 'success') {
    return (
      <AuthCard
        title="Email verified"
        footer={
          <Link to="/" className="text-accent font-medium hover:underline">
            Continue to the app
          </Link>
        }
      >
        <EmptyState
          icon={CircleCheck}
          title="You're verified"
          description="Thanks — your email address is confirmed."
        />
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Verification failed"
      footer={
        <Link to="/login" className="text-accent font-medium hover:underline">
          Back to sign in
        </Link>
      }
    >
      <EmptyState
        icon={CircleX}
        title="This link didn't work"
        description="The verification link is invalid or has expired. Sign in and request a new one from your account."
      />
    </AuthCard>
  );
}
