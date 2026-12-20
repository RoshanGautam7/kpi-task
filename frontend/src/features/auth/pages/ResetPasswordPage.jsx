import { useState } from 'react';
import { session } from '@/api/session';
import { resetPassword } from '../api';
import { AuthPage, TextLink } from '../components/AuthPage';
import { SchemaForm } from '../components/SchemaForm';
import { resetSchema } from '../schemas';
import { useLinkToken } from '../useLinkToken';

export function ResetPasswordPage() {
  const token = useLinkToken();
  const [done, setDone] = useState(false);

  if (done) {
    return (
      <AuthPage
        title="Password changed"
        description="Every device was signed out."
        footer={<TextLink to="/login">Sign in</TextLink>}
      />
    );
  }

  if (!token) {
    return (
      <AuthPage
        title="Open your reset link"
        description="Use the link in the reset email to choose a new password."
        footer={<TextLink to="/forgot-password">Request a new link</TextLink>}
      />
    );
  }

  return (
    <AuthPage
      title="Choose a new password"
      footer={<TextLink to="/forgot-password">Request a new link</TextLink>}
    >
      <SchemaForm
        schema={resetSchema}
        submitLabel="Change password"
        onSubmit={async ({ password }) => {
          await resetPassword({ token, password });
          session.end();
          setDone(true);
        }}
        fields={[
          {
            name: 'password',
            label: 'New password',
            type: 'password',
            autoComplete: 'new-password',
            hint: 'At least 10 characters',
          },
        ]}
      />
    </AuthPage>
  );
}
