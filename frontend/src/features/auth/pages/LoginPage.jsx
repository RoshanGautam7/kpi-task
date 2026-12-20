import { Navigate, useLocation } from 'react-router';
import { session } from '@/api/session';
import { AuthPage, TextLink } from '../components/AuthPage';
import { SchemaForm } from '../components/SchemaForm';
import { loginSchema } from '../schemas';
import { useSession } from '../useSession';

export function LoginPage() {
  const { status } = useSession();
  const from = useLocation().state?.from;

  if (status === 'signedIn') return <Navigate to={from ?? '/account/security'} replace />;

  return (
    <AuthPage
      title="Sign in"
      footer={
        <>
          <TextLink to="/register">Create an account</TextLink>
          <TextLink to="/forgot-password">Forgot password?</TextLink>
          <TextLink to="/verify-email">Resend verification</TextLink>
        </>
      }
    >
      <SchemaForm
        schema={loginSchema}
        submitLabel="Sign in"
        onSubmit={(values) => session.login(values)}
        fields={[
          { name: 'email', label: 'Email', type: 'email', autoComplete: 'username' },
          {
            name: 'password',
            label: 'Password',
            type: 'password',
            autoComplete: 'current-password',
          },
        ]}
      />
    </AuthPage>
  );
}
