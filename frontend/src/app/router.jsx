import { Activity, ShieldCheck } from 'lucide-react';
import { createBrowserRouter } from 'react-router';
import { ErrorState } from '@/components/ui/ErrorState';
import { Skeleton } from '@/components/ui/Skeleton';
import { RequireAuth } from '@/features/auth/components/RequireAuth';
import { NotFoundPage } from '@/features/system/NotFoundPage';
import { StatusPage } from '@/features/system/StatusPage';
import { DashboardLayout } from '@/layouts/DashboardLayout';

const fallback = <Skeleton className="m-8 w-48" />;

// Loads a named page on first visit, so each is a separate bundle.
const page = (path, load, name) => ({
  path,
  hydrateFallbackElement: fallback,
  lazy: async () => ({ Component: (await load())[name] }),
});

const navigation = [
  { to: '/', label: 'System status', icon: Activity },
  { to: '/account/security', label: 'Security', icon: ShieldCheck },
];
const pages = [
  { index: true, element: <StatusPage /> },
  {
    element: <RequireAuth />,
    children: [
      page('account/security', () => import('@/features/auth/pages/SecurityPage'), 'SecurityPage'),
    ],
  },
];
const standalone = [
  page('login', () => import('@/features/auth/pages/LoginPage'), 'LoginPage'),
  page('register', () => import('@/features/auth/pages/RegisterPage'), 'RegisterPage'),
  page(
    'forgot-password',
    () => import('@/features/auth/pages/ForgotPasswordPage'),
    'ForgotPasswordPage',
  ),
  page(
    'reset-password',
    () => import('@/features/auth/pages/ResetPasswordPage'),
    'ResetPasswordPage',
  ),
  page('verify-email', () => import('@/features/auth/pages/VerifyEmailPage'), 'VerifyEmailPage'),
];

export const router = createBrowserRouter([
  {
    element: <DashboardLayout sections={[{ items: navigation }]} />,
    errorElement: (
      <ErrorState
        description="Reload the page to continue."
        onRetry={() => window.location.reload()}
      />
    ),
    hydrateFallbackElement: <Skeleton className="m-8 w-48" />,
    children: pages,
  },
  ...standalone,
  { path: '*', element: <NotFoundPage /> },
]);
