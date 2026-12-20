import { useMutation } from '@tanstack/react-query';
import { Button } from '@/components/ui/Button';
import { resendVerification, verifyEmail } from '../api';
import { AuthPage, TextLink } from '../components/AuthPage';
import { EmailRequestForm } from '../components/EmailRequestForm';
import { useLinkToken } from '../useLinkToken';

export function VerifyEmailPage() {
  const token = useLinkToken();
  // Confirmed by a button, so that mail scanners opening the link do not spend it.
  const verify = useMutation({ mutationFn: () => verifyEmail({ token }) });
  const footer = <TextLink to="/login">Go to sign in</TextLink>;

  if (verify.isSuccess) {
    return <AuthPage title="Email verified" description="Thank you." footer={footer} />;
  }

  if (token && !verify.isError) {
    return (
      <AuthPage title="Confirm your email" footer={footer}>
        <Button onClick={() => verify.mutate()} loading={verify.isPending}>
          Verify email
        </Button>
      </AuthPage>
    );
  }

  return (
    <AuthPage
      title="Get a verification link"
      description="Enter your email and we will send a new link."
      footer={footer}
    >
      {verify.isError && (
        <p role="alert" className="text-danger">
          {verify.error.message}
        </p>
      )}
      <EmailRequestForm
        submitLabel="Send link"
        send={resendVerification}
        sentMessage="If that account needs verification, an email is on its way."
      />
    </AuthPage>
  );
}
