// Invented content for the development-only styleguide. Never import in product code.
export const SAMPLE_TODAY = '2026-11-29';

const [maya, jon, priya, tomas, lena] = [
  'Maya Chen',
  'Jon Bell',
  'Priya Nair',
  'Tomás Ruiz',
  'Lena Fischer',
].map((name) => ({ id: name, name }));

const design = { name: 'Design', tone: 'violet' };
const web = { name: 'Web', tone: 'accent' };
const content = { name: 'Content', tone: 'teal' };
const research = { name: 'Research', tone: 'warning' };

export const SAMPLE_WORKSPACE = { name: 'Northwind Studio', detail: 'Sample workspace' };

export const SAMPLE_PROJECT = {
  name: 'Website relaunch',
  description: 'New marketing site and help centre for the spring release.',
  status: { label: 'Active', tone: 'success' },
  members: [maya, jon, priya, tomas, lena],
};

function task(id, status, priority, title, description, extra) {
  return {
    id,
    status,
    priority,
    title,
    description,
    labels: [],
    assignees: [],
    dueDate: null,
    checklist: null,
    ...extra,
  };
}

export const SAMPLE_TASKS = [
  task(
    '1',
    'backlog',
    'low',
    'Audit old blog redirects',
    'List addresses that still get traffic.',
    {
      labels: [web],
    },
  ),
  task('2', 'backlog', 'medium', 'Plan customer interviews', 'Pick six accounts and questions.', {
    labels: [research],
    assignees: [lena],
    dueDate: '2026-12-18',
  }),
  task('3', 'todo', 'high', 'Write pricing page copy', 'Plain plan descriptions and a short FAQ.', {
    labels: [content],
    assignees: [priya],
    dueDate: '2026-12-04',
    checklist: { done: 0, total: 4 },
  }),
  task('4', 'todo', 'medium', 'Choose photography', 'Shortlist images and confirm the licences.', {
    labels: [design],
    assignees: [maya, priya],
    dueDate: '2026-12-09',
  }),
  task('5', 'in_progress', 'urgent', 'Build responsive navigation', 'Menu and mobile drawer.', {
    labels: [web, design],
    assignees: [jon, maya],
    dueDate: '2026-11-27',
    checklist: { done: 3, total: 5 },
  }),
  task('6', 'in_progress', 'high', 'Design help centre templates', 'Article and search layouts.', {
    labels: [design],
    assignees: [maya],
    dueDate: '2026-12-02',
    checklist: { done: 2, total: 6 },
  }),
  task(
    '7',
    'in_review',
    'medium',
    'Accessibility pass on forms',
    'Labels, errors and focus order.',
    {
      labels: [web],
      assignees: [tomas, jon, lena, priya],
      dueDate: '2026-12-01',
      checklist: { done: 7, total: 7 },
    },
  ),
  task('8', 'blocked', 'high', 'Connect analytics', 'Waiting for the privacy review to finish.', {
    labels: [web],
    assignees: [tomas],
    dueDate: '2026-12-07',
  }),
  task('9', 'completed', 'medium', 'Agree site map', 'Final page list and ownership.', {
    labels: [content, research],
    assignees: [lena, priya],
    dueDate: '2026-11-20',
    checklist: { done: 3, total: 3 },
  }),
];
