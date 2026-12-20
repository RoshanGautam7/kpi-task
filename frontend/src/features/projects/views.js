import {
  CalendarDays,
  ChartColumn,
  Gauge,
  LayoutList,
  SquareKanban,
  SquareStack,
  Workflow,
} from 'lucide-react';

export const PROJECT_VIEWS = [
  { value: 'overview', label: 'Overview', icon: SquareStack },
  { value: 'list', label: 'List', icon: LayoutList },
  { value: 'board', label: 'Board', icon: SquareKanban },
  { value: 'dashboard', label: 'Dashboard', icon: ChartColumn },
  { value: 'workload', label: 'Workload', icon: Gauge },
  { value: 'calendar', label: 'Calendar', icon: CalendarDays },
  { value: 'workflow', label: 'Workflow', icon: Workflow },
];
