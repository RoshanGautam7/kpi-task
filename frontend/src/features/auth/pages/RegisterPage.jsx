import { useState } from 'react';
import { register } from '../api';
import { AuthPage, TextLink } from '../components/AuthPage';
import { SchemaForm } from '../components/SchemaForm';
import { registerSchema } from '../schemas';

export function RegisterPage() {
  const [sentTo, setSentTo] = useState(null);

  if (sentTo) {
    return (
      <AuthPage
        title="Check your email"
        description={`We sent a message to ${sentTo}. Follow it to continue.`}
        footer={<TextLink to="/login">Go to sign in</TextLink>}
      />
    );
  }

  return (
    <AuthPage title="Create your account" footer={<TextLink to="/login">Sign in instead</TextLink>}>
      <SchemaForm
        schema={registerSchema}
        submitLabel="Create account"
        onSubmit={async (values) => {
          await register(values);
          setSentTo(values.email);
        }}
        fields={[
          { name: 'fullName', label: 'Full name', autoComplete: 'name' },
          { name: 'email', label: 'Email', type: 'email', autoComplete: 'email' },
          {
            name: 'password',
            label: 'Password',
            type: 'password',
            autoComplete: 'new-password',
            hint: 'At least 10 characters',
          },
        ]}
      />
    </AuthPage>
  );
}
