import {
  CalendarCheck,
  Clock,
  FolderKanban,
  Gauge,
  LayoutDashboard,
  ListChecks,
  Palette,
  TriangleAlert,
  Users,
} from 'lucide-react';

// A single source of truth for the primary navigation. New sections are added
// here as their features are built, so the sidebar and mobile menu stay in step.
export const primaryNav = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/projects', label: 'Projects', icon: FolderKanban },
  { to: '/tasks', label: 'My Tasks', icon: ListChecks },
  { to: '/kpi', label: 'KPI', icon: Gauge },
  { to: '/checkins', label: 'Check-ins', icon: Clock },
  { to: '/meetings', label: 'Meetings', icon: CalendarCheck },
  { to: '/team', label: 'Team', icon: Users },
  // Dummy item for testing errors: no route exists, so it opens "Page not found".
  { to: '/error', label: 'Error', icon: TriangleAlert },
];

const devNav = [{ to: '/styleguide', label: 'Styleguide', icon: Palette }];

export function getNavItems() {
  return import.meta.env.DEV ? [...primaryNav, ...devNav] : primaryNav;
}
