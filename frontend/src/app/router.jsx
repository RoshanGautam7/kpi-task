import { createBrowserRouter } from 'react-router';
import { ComingSoonPage } from '@/features/system/ComingSoonPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { AppLayout } from '@/layouts/AppLayout';

const children = [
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
];

// Dev-only component gallery, statically dropped from production builds.
if (import.meta.env.DEV) {
  children.push({
    path: 'styleguide',
    lazy: async () => ({
      Component: (await import('@/features/system/StyleguidePage')).StyleguidePage,
    }),
  });
}

children.push({
  path: '*',
  element: <ComingSoonPage title="Page not found" description="This page does not exist." />,
});

export const router = createBrowserRouter([{ element: <AppLayout />, children }]);
