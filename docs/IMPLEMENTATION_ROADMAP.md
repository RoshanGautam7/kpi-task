# WorkFlow CRM: Implementation Roadmap

Requirements: [MASTER_SPECIFICATION](MASTER_SPECIFICATION.md). Session rules: [CLAUDE.md](../CLAUDE.md).

**How this relates to other documents.** This roadmap gives the order, tasks, verification and status of each phase. [IMPLEMENTATION_PLAN](IMPLEMENTATION_PLAN.md) uses the same phase numbers and lists the tables, endpoints and UI in each. A change to phase scope or order must be made in both. Dated command results go in [IMPLEMENTATION_STATUS](IMPLEMENTATION_STATUS.md).

Status values: `NOT STARTED`, `IN PROGRESS`, `BLOCKED`, `COMPLETE`.

## Overview

| # | Phase | Depends on | Milestone | Status |
|---|---|---|---|---|
| 1 | Project Initialisation and Infrastructure | Design approval | M1 | NOT STARTED |
| 2 | Database, Migrations and Tenant Isolation | 1 | M1 | IN PROGRESS |
| 3 | Authentication and Sessions | 2 | M1 | IN PROGRESS |
| 4 | Workspaces, Members, Invitations and RBAC Core | 3 | M2 | NOT STARTED |
| 5 | Role and Permission Management | 4 | M2 | NOT STARTED |
| 6 | Project Management | 5 | M3 | NOT STARTED |
| 7 | Project Memberships | 6 | M3 | NOT STARTED |
| 8 | Tasks, Assignments, Kanban and Workflow | 7 | M3 | NOT STARTED |
| 9 | Personal To-do Management | 3 | M4 | NOT STARTED |
| 10 | Comments, Checklists, Attachments and History | 8 | M4 | NOT STARTED |
| 11 | Performance Evaluation | 10 | M5 | NOT STARTED |
| 12 | Notifications and Real Time | 9, 10 | M5 | NOT STARTED |
| 13 | Dashboards, Reports and Exports | 11, 12 | M6 | NOT STARTED |
| 14 | Calendar, Team Pages and Frontend Polish | 13 | M6 | NOT STARTED |
| 15 | Security Testing and Production Deployment | 14 | M6 | NOT STARTED |

```mermaid
flowchart LR
  P1-->P2-->P3-->P4-->P5-->P6-->P7-->P8-->P10-->P11-->P13
  P3-->P9-->P12
  P10-->P12-->P13-->P14-->P15
```

Default execution is in number order, one phase at a time.

## Milestones

| Milestone | Phases | Result |
|---|---|---|
| M1 Foundation | 1–3 | Users can register and sign in on an isolated database |
| M2 Organisations | 4–5 | Teams can create workspaces, invite people and control access |
| M3 Core work management | 6–8 | First internally usable version: projects, members, tasks, board |
| M4 Daily use | 9–10 | Personal to-dos and collaboration on tasks |
| M5 Differentiators | 11–12 | Performance reviews and notifications |
| M6 Release | 13–15 | Reporting, polish, production deployment |

## Rules for every phase

**Before starting:** dependencies are `COMPLETE`, the user has approved this phase, and the files to be created or changed have been listed.

**Verification (applies to all phases, in addition to each phase's own):**
- [ ] Migrations apply cleanly
- [ ] Lint, tests and build pass
- [ ] Every new endpoint enforces authentication, authorisation and validation
- [ ] Every new tenant route is tested with another workspace's IDs
- [ ] New screens have loading, empty and error states and work at mobile width
- [ ] Frontend is verified against the real API
- [ ] Documentation, this roadmap and IMPLEMENTATION_STATUS are updated

A phase with unresolved critical errors stays open. Anything unverified is stated. Checks that cannot apply yet (for example, no endpoints) are marked not applicable.

---

## Phase 1: Project Initialisation and Infrastructure
**Status:** NOT STARTED · **Depends on:** design approval

**Objective:** A runnable, testable empty application with agreed tooling and visual direction.

**Key tasks**
- [ ] Create a git repository inside `to-do-crm/` with `.gitignore`
- [ ] Set up backend and frontend skeletons in JavaScript ES modules
- [ ] Run PostgreSQL in Docker for development and test
- [ ] Prove the Prisma 7 JavaScript setup; pin dependency versions
- [ ] Add environment validation, `.env.example`, logging with redaction, error format, health checks
- [ ] Create design tokens, light and dark themes, layouts and core UI components
- [ ] Set up lint, test runners and GitHub Actions with dependency audit
- [ ] Write README and DEVELOPMENT; add real commands to CLAUDE.md

**Testing and verification**
- [ ] Both applications start from the documented commands
- [ ] CI passes on a clean checkout
- [ ] Missing or weak configuration stops startup
- [ ] A test confirms secrets are redacted from logs
- [ ] User approves the visual direction

## Phase 2: Database, Migrations and Tenant Isolation
**Status:** IN PROGRESS (verified locally; CI not run) · **Depends on:** 1

**Objective:** The full schema, with integrity and isolation enforced by PostgreSQL.

**Design:** [DATABASE_SECURITY](DATABASE_SECURITY.md). Test IDs below are defined in its section 9.

**Key tasks**
- [x] Create the Prisma schema and migrations for all tables
- [x] Add composite foreign keys, indexes, checks, partial unique indexes and triggers
- [x] Write the superuser role bootstrap and separate connection settings for migration, application, worker and test roles
- [x] Apply schema changes P1 to P5
- [x] Grant privileges explicitly; enable and force Row-Level Security with policies on 37 tables
- [x] Add immutability protections and database-managed IDs and `updated_at`
- [x] Refuse API startup on a privileged database role
- [ ] Commit the expected-object manifest and run the updated CI
- [x] Build the tenant transaction wrapper
- [x] Seed permissions and system roles, safe to rerun
- [x] Include the workflow tables, constraints and the `project.manage_workflow` permission
- [x] Build test helpers with two separate workspaces

**Testing and verification**
- [x] Migrations build an empty database; rerunning the seed creates no duplicates
- [x] Cross-workspace and cross-project links are rejected
- [x] Assigning an inactive or non-member is rejected by the database
- [x] Queries without tenant context return no tenant rows
- [x] Tests run as `wf_test` and abort if the role is privileged
- [x] Catalogue checks C1 to C8 fail on any missing or unexpected role, policy, grant, trigger, function, constraint or index
- [x] Behaviour tests B1 to B10, integrity tests G1 to G19 and race tests R1 to R8 pass
- [x] Mutation check M1 proves the suite detects a removed control; M2 and M3 pass
- [x] Drift comparison passes, as a supplementary signal only

## Phase 3: Authentication and Sessions
**Status:** IN PROGRESS (core verified locally; database tests crash intermittently) · **Depends on:** 2

**Objective:** Secure accounts and session lifecycle.

**Key tasks**
- [x] Registration, login, logout, logout everywhere
- [x] Argon2id, access tokens, rotating refresh tokens with reuse detection
- [x] Email verification, forgot, reset and change password
- [x] CSRF protection and rate limiting
- [ ] Profile, avatar (local storage driver), session list, login history, deactivation
- [ ] Platform account suspension
- [ ] Outbox, mailer, audit logging and job runner
- [ ] Authentication and profile screens; AUTHENTICATION document

**Testing and verification**
- [x] Unit tests for password and token utilities
- [x] Integration tests for registration, login and rotation
- [x] Reused refresh token revokes the session; parallel tabs stay signed in
- [x] Expired, invalid and suspended-user tokens are refused
- [x] CSRF, rate limit and account enumeration tests pass

## Phase 4: Workspaces, Members, Invitations and RBAC Core
**Status:** NOT STARTED · **Depends on:** 3

**Objective:** Isolated organisations with enforced permissions.

**Key tasks**
- [ ] Workspace create, update, delete, logo, settings and switching
- [ ] Workspace context middleware and reusable permission service
- [ ] Invitations: send, resend, revoke, accept, expire
- [ ] Member list, roles, suspension and removal; ownership protection
- [ ] Default performance weights for new workspaces
- [ ] Selector, creation, settings, member and invitation screens

**Testing and verification**
- [ ] Permission service tested against the full role matrix
- [ ] Register, create workspace, invite and accept works end to end
- [ ] Users cannot reach another workspace
- [ ] Self-promotion and over-granting are refused
- [ ] The last Owner cannot be removed

## Phase 5: Role and Permission Management
**Status:** NOT STARTED · **Depends on:** 4

**Objective:** Administrators can manage roles and review security activity.

**Key tasks**
- [ ] Custom role create, update and delete
- [ ] Permission catalogue and role assignment screens
- [ ] Audit log endpoint and screen
- [ ] AUTHORIZATION document

**Testing and verification**
- [ ] System roles cannot be changed
- [ ] A custom role cannot exceed its creator's permissions
- [ ] A role in use cannot be deleted
- [ ] Role changes apply on the next request and are audited

## Phase 6: Project Management
**Status:** NOT STARTED · **Depends on:** 5

**Objective:** Private projects with a controlled lifecycle.

**Key tasks**
- [ ] Project create, view, edit and soft delete; creator becomes Manager
- [ ] Status transitions, archive and restore
- [ ] Search, filters, sorting and pagination
- [ ] Activity logging service
- [ ] Create the default workflow with each project
- [ ] List, form and overview screens

**Testing and verification**
- [ ] Unit tests for the project service and status transitions
- [ ] Non-members receive 404; Owner and Admin can see all projects
- [ ] Archived projects are read-only
- [ ] Creation with memberships is atomic

## Phase 7: Project Memberships
**Status:** NOT STARTED · **Depends on:** 6

**Objective:** Control who works on each project and in what role.

**Key tasks**
- [ ] Add one or several members, change role, remove
- [ ] Multiple managers; keep at least one on an active project
- [ ] Members screen

**Testing and verification**
- [ ] Duplicate, inactive and cross-workspace members are rejected
- [ ] The only Manager cannot be removed or demoted
- [ ] Re-adding a member reactivates the same record

Removal with task reassignment is completed in Phase 8.

## Phase 8: Tasks, Assignments, Kanban and Workflow
**Status:** NOT STARTED · **Depends on:** 7

**Objective:** Create, assign and track work.

**Key tasks**
- [ ] Project workflow configuration: statuses, order, colours, transitions, default status, permissions and work-in-progress limits
- [ ] Workflow tab
- [ ] Task create, edit, delete, priorities, dates, estimates and labels
- [ ] Multi-assignment with individual status and completion
- [ ] Status transitions, status and due-date history, optional auto "In Review"
- [ ] Member removal preview, reassignment and unassignment
- [ ] Search, filters, overdue and upcoming views
- [ ] Task list, detail drawer and drag-and-drop board with rollback

**Testing and verification**
- [ ] Only active project members can be assigned
- [ ] Forbidden transitions, unauthorised moves and moves into a full status are refused, including concurrent ones
- [ ] Archiving a status moves its tasks and keeps history
- [ ] Overdue, progress and completion work with custom statuses
- [ ] One invalid assignee rejects the whole request
- [ ] Concurrent assignment and removal cannot leave an invalid assignment
- [ ] Assignees finishing does not complete the task
- [ ] Stale edits are refused; a rejected board move returns the card

## Phase 9: Personal To-do Management
**Status:** NOT STARTED · **Depends on:** 3 (scheduled after 8 by default)

**Objective:** Private to-dos independent of projects and workspaces.

**Key tasks**
- [ ] Personal task create, edit, delete, complete and reopen
- [ ] Categories, priorities, due dates and reminder times
- [ ] Recurrence rules and generation job
- [ ] Today, upcoming, overdue, completed and list views with search

**Testing and verification**
- [ ] Unit tests for the personal task service and recurrence
- [ ] Other users, workspace Owners and platform operators cannot read them
- [ ] Rerunning the recurrence job creates no duplicates
- [ ] Dates are correct across timezones and month ends

Reminder delivery arrives in Phase 12; the calendar view in Phase 14.

## Phase 10: Comments, Checklists, Attachments and History
**Status:** NOT STARTED · **Depends on:** 8

**Objective:** Collaboration and traceability on tasks.

**Key tasks**
- [ ] Comments with edit history, moderation and mentions
- [ ] Checklists
- [ ] Secure attachments with S3-compatible storage driver
- [ ] Task history and project activity timeline
- [ ] Task dependency table only; interface is later work

**Testing and verification**
- [ ] Only authors edit; moderators delete but cannot rewrite
- [ ] Mentions are limited to active project members
- [ ] Spoofed file types, oversize files and path traversal are rejected
- [ ] Downloads require access to the task
- [ ] Cross-site scripting payloads do not execute

## Phase 11: Performance Evaluation
**Status:** NOT STARTED · **Depends on:** 10

**Objective:** Fair, explainable and auditable performance reviews.

**Key tasks**
- [ ] Task quality ratings and versioned weights
- [ ] Metric calculation, methodology v1
- [ ] Monthly and quarterly reviews, publishing, responses and revisions
- [ ] My performance, team, evaluation and history screens

**Testing and verification**
- [ ] Calculations match the worked example in BUSINESS_RULES
- [ ] Shared tasks, moved deadlines, cancelled tasks and missing data are covered
- [ ] Drafts are hidden from the reviewee; self-review is refused
- [ ] Published scores do not change when tasks change later

## Phase 12: Notifications and Real Time
**Status:** NOT STARTED · **Depends on:** 9, 10 (review notices also need 11)

**Objective:** Timely, authorised in-app and email notifications.

**Key tasks**
- [ ] Deliver all notification events from the outbox
- [ ] Authenticated Socket.IO connections
- [ ] Deadline, overdue and personal reminder jobs with retries
- [ ] Notification centre, unread count and preferences

**Testing and verification**
- [ ] Rerun jobs create no duplicates; failures retry and are logged
- [ ] Removed or suspended users receive nothing further
- [ ] Preferences are honoured; security emails cannot be disabled

## Phase 13: Dashboards, Reports and Exports
**Status:** NOT STARTED · **Depends on:** 11, 12

**Objective:** Accurate, permission-aware insight.

**Key tasks**
- [ ] Workspace, personal and project dashboards
- [ ] Reports with date, project and member filters
- [ ] Background CSV and PDF exports with expiry

**Testing and verification**
- [ ] Figures match seeded data
- [ ] Query plans are reviewed at realistic volume; no N+1 queries
- [ ] Exports contain only authorised data; formula injection is escaped

## Phase 14: Calendar, Team Pages and Frontend Polish
**Status:** NOT STARTED · **Depends on:** 13

**Objective:** Complete remaining screens and bring the interface to release quality.

**Key tasks**
- [ ] Month, week and day calendars for tasks, projects and reminders
- [ ] Member directory, detail, history and workload
- [ ] Platform administration and application settings (propose any schema change first)
- [ ] Accessibility, responsive, theme and code-splitting review

**Testing and verification**
- [ ] Keyboard and screen-reader checks pass
- [ ] Mobile, tablet and desktop layouts are checked
- [ ] Calendar dates do not shift between timezones
- [ ] No dead buttons or mock data remain

## Phase 15: Security Testing and Production Deployment
**Status:** NOT STARTED · **Depends on:** 14

**Objective:** A verified, recoverable production release.

**Key tasks**
- [ ] Security review against SECURITY and OWASP guidance; load check
- [ ] Linux VPS, Nginx, HTTPS, systemd, restricted database users
- [ ] Encrypted backups, monitoring, error tracking, graceful shutdown
- [ ] Deployment pipeline with a controlled migration step
- [ ] API, DEPLOYMENT, TESTING and CHANGELOG documents

**Testing and verification**
- [ ] The 14-step end-to-end journey in specification section 24 passes
- [ ] All unit, integration, authorisation and security suites pass
- [ ] A backup is restored successfully
- [ ] Deployment is verified on staging
- [ ] No critical or high findings remain

## Later (not scheduled)

Multi-factor authentication, Gantt and dependency interface, moving tasks between projects, billing, Redis and BullMQ, multiple application instances.
