# WorkFlow CRM: Design

Status: direction revised 2026-11-29 to a project-management dashboard style ("Clear blue"). **Awaiting visual approval.**

## Direction

A clean, calm SaaS workspace: white and light-grey surfaces, thin borders, soft shadows, one blue accent, dense but readable. The identity is our own; no other product's branding or logo is used.

Review it in development at `/styleguide` (tokens and components) and `/styleguide/project` (full layout with invented sample data). Neither page is included in production builds.

## Tokens

Defined in `frontend/src/styles/tokens.css` for light and dark, and exposed as Tailwind colours in `styles/index.css`. Use token names, never raw colour values.

| Token | Use |
|---|---|
| `canvas` | Page background |
| `surface` | Sidebar, top bar, cards |
| `raised` | Task cards, menus, dialogs |
| `sunken` | Board columns, tracks, hover |
| `ink`, `muted` | Primary and secondary text |
| `line`, `line-strong` | Dividers; form borders and hover |
| `accent` (+ `-hover`, `-ink`, `-soft`) | Primary actions, selection, links |
| `success`, `warning`, `danger` (+ `-soft`) | State |
| `violet`, `teal` (+ `-soft`) | Labels and categories |
| `shadow-card`, `shadow-float` | Resting cards; overlays |

Text pairs target WCAG AA (4.5:1); form borders target 3:1.

## Type, shape and spacing

- Inter. Body 14px, secondary 12–13px, page title 20–24px, headings semibold.
- Radius: controls 8px (`rounded-lg`), badges 6px, cards 12px, board columns 16px.
- 4px spacing grid. Card padding 14–20px, board gap 12px.
- Lucide icons, 16px in controls. Decorative icons are `aria-hidden`.
- Motion is short and honours reduced motion.

## Layout

| Width | Navigation |
|---|---|
| Below 768px | Drawer from the top bar |
| 768–1023px | Icon rail, plus drawer for labels |
| 1024px and up | Fixed sidebar, collapsible to the rail; remembered per browser |

A project page stacks: header (name, status, member avatars), view tabs (Overview, List, Board, Dashboard, Workload, Calendar, Workflow), toolbar (Group, Hide, Filter, Share), then the view. Tabs and board scroll sideways inside their own area; the page never does.

## Components

| Component | Location |
|---|---|
| Primitives, including `ProgressBar`, `Badge`, `AvatarGroup`, `Tabs`, `Dropdown` | `components/ui` |
| `Sidebar`, `Topbar`, `Brand`, `WorkspaceBadge` | `components/layout` |
| `DashboardLayout` | `layouts` |
| `ProjectHeader`, view list | `features/projects` |
| `Board`, `BoardColumn`, `TaskCard`, `BoardToolbar` | `features/board` |

Project and board components are presentational: data and callbacks come in as props. Later phases connect them to the API.

## Task card

Priorities are Low, Medium, High and Critical, as in the specification. The sample board still says "Urgent" until the code change is approved.

Labels, title, two-line description, checklist progress, priority, due date and assignees. Colour never carries meaning alone: priority has text, and overdue dates are announced as overdue. Finished tasks are never overdue.

## Workflow tab: Project Workflow Configuration

Planned for Phase 8; rules are in [BUSINESS_RULES](BUSINESS_RULES.md) section 5A. Not built yet.

| Part | Design intent |
|---|---|
| Status list | Ordered rows: drag handle plus move up and down buttons, colour swatch, name, category, limit, default marker |
| Status editor | Drawer with name, category (fixed after creation), colour from seven token swatches, optional limit |
| Transitions | Matrix of from and to with a managers-only option; a per-status list on narrow screens. Warn about statuses with no way out |
| Archive | Confirmation that names the task count and asks for a replacement |
| Without `project.manage_workflow` | Read-only view |
| Board | Columns, order and colours come from the workflow; the count shows `3 / 5` and a full column is marked in text and colour |

Colour names map to tokens: Slate `line-strong`, Violet `violet`, Blue `accent`, Teal `teal`, Amber `warning`, Red `danger`, Green `success`. The sample board still uses fixed default statuses.

## Not decided or not built

- Drag and drop (Phase 8, dnd-kit). It must keep a keyboard alternative.
- Overview, List, Dashboard, Workload, Calendar and Workflow views have tabs only.
- Whether production sidebar items match the sample menu. Real routes appear only when their feature exists.
- The workspace badge becomes a switcher in Phase 4.
