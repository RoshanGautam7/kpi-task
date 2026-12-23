import { createBrowserRouter } from 'react-router';
import { RequireAnonymous, RequireAuth } from '@/components/auth/guards';
import { AccountPage } from '@/features/account/AccountPage';
import { CheckinsPage } from '@/features/checkins/CheckinsPage';
import { LoginPage } from '@/features/auth/LoginPage';
import { KpiPage } from '@/features/kpi/KpiPage';
import { MeetingsPage } from '@/features/meetings/MeetingsPage';
import { ProjectPage } from '@/features/projects/ProjectPage';
import { ProjectsPage } from '@/features/projects/ProjectsPage';
import { MyTasksPage } from '@/features/tasks/MyTasksPage';
import { TeamPage } from '@/features/team/TeamPage';
import { ComingSoonPage } from '@/features/system/ComingSoonPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { AppLayout } from '@/layouts/AppLayout';
import { AuthLayout } from '@/layouts/AuthLayout';

const appChildren = [
  { index: true, element: <DashboardPage /> },
  { path: 'projects', element: <ProjectsPage /> },
  { path: 'projects/:projectId', element: <ProjectPage /> },
  { path: 'tasks', element: <MyTasksPage /> },
  { path: 'kpi', element: <KpiPage /> },
  { path: 'checkins', element: <CheckinsPage /> },
  { path: 'meetings', element: <MeetingsPage /> },
  { path: 'team', element: <TeamPage /> },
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
  // Signing in: only for signed-out visitors.
  {
    element: <RequireAnonymous />,
    children: [{ element: <AuthLayout />, children: [{ path: 'login', element: <LoginPage /> }] }],
  },

  // The application shell: everything behind authentication.
  {
    element: <RequireAuth />,
    children: [{ element: <AppLayout />, children: appChildren }],
  },
]);
