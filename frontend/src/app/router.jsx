import { createBrowserRouter } from 'react-router';
import { RequireAnonymous, RequireAuth } from '@/components/auth/guards';
import { AccountPage } from '@/features/account/AccountPage';
import { AcceptInvitePage } from '@/features/auth/AcceptInvitePage';
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage';
import { LoginPage } from '@/features/auth/LoginPage';
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage';
import { SetupPage } from '@/features/auth/SetupPage';
import { VerifyEmailPage } from '@/features/auth/VerifyEmailPage';
import { ComingSoonPage } from '@/features/system/ComingSoonPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { AppLayout } from '@/layouts/AppLayout';
import { AuthLayout } from '@/layouts/AuthLayout';

const appChildren = [
  { index: true, element: <DashboardPage /> },
  {
    path: 'projects',
    element: <ComingSoonPage title="Projects" description="Create and manage team projects." />,
  },
  {
    path: 'tasks',
    element: <ComingSoonPage title="My Tasks" description="Everything assigned to you." />,
  },
  {
    path: 'team',
    element: <ComingSoonPage title="Team" description="Members, workload and performance." />,
  },
  { path: 'account', element: <AccountPage /> },
];

// Dev-only component gallery, statically dropped from production builds.
if (import.meta.env.DEV) {
  appChildren.push({
    path: 'styleguide',
    lazy: async () => ({
      Component: (await import('@/features/system/StyleguidePage')).StyleguidePage,
    }),
  });
}

appChildren.push({
  path: '*',
  element: <ComingSoonPage title="Page not found" description="This page does not exist." />,
});

export const router = createBrowserRouter([
  // Confirming an email works whether or not you are signed in.
  { element: <AuthLayout />, children: [{ path: 'verify-email', element: <VerifyEmailPage /> }] },

  // Sign-in, setup and recovery: only for signed-out visitors.
  {
    element: <RequireAnonymous />,
    children: [
      {
        element: <AuthLayout />,
        children: [
          { path: 'login', element: <LoginPage /> },
          { path: 'setup', element: <SetupPage /> },
          { path: 'accept-invite', element: <AcceptInvitePage /> },
          { path: 'forgot-password', element: <ForgotPasswordPage /> },
          { path: 'reset-password', element: <ResetPasswordPage /> },
        ],
      },
    ],
  },

  // The application shell: everything behind authentication.
  {
    element: <RequireAuth />,
    children: [{ element: <AppLayout />, children: appChildren }],
  },
]);
