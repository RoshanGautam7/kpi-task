import { forgotPassword } from '../api';
import { AuthPage, TextLink } from '../components/AuthPage';
import { EmailRequestForm } from '../components/EmailRequestForm';

export function ForgotPasswordPage() {
  return (
    <AuthPage
      title="Reset your password"
      description="Enter your email and we will send you a link."
      footer={<TextLink to="/login">Back to sign in</TextLink>}
    >
      <EmailRequestForm
        submitLabel="Send reset link"
        send={forgotPassword}
        sentMessage="If that account exists, a reset email is on its way."
      />
    </AuthPage>
  );
}
