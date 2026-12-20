# WorkFlow CRM: Business Rules

Status: proposed, awaiting approval. Rule IDs are referenced by tests.

"Decided" rules were confirmed by the product owner on 2026-11-29. All others are proposals.

## 1. Conflicts and gaps in the specification

| # | Issue | Resolution |
|---|---|---|
| C1 | Super Admin's reach is undefined | **Decided:** platform operator flag, no tenant content access. Workspaces get an Owner role |
| C2 | Visibility for non-members is undefined | **Decided:** private; Owner and Admin see all projects |
| C3 | Completion with multiple assignees is configurable but undefined | **Decided:** manual; optional per-project move to In Review |
| C4 | RLS is "consider" | **Decided:** built in Phase 2 |
| C5 | Spec's `models/` duplicates Prisma | Feature modules with repositories |
| C6 | `user.*` permissions and `/users/:id/status` would let one tenant alter a global account | Workspace actions affect membership; account status is platform-only |
| C7 | Flat routes carry no tenant | Workspace ID in the path |
| C8 | "Project Manager" is both a workspace default and a project role | Roles carry a scope; see SECURITY |
| C9 | One `project_manager` relationship versus several managers | Managers are project members with the Manager role |
| C10 | Archived is a status, yet restore needs the previous one | `archived_at` flag |
| C11 | Date-only versus timestamp is unclear | Rules DT-1 to DT-4 |
| C12 | Controlled removal is not defined | Rules PM-4 to PM-8 |
| C13 | No data source for quality or collaboration | Manual ratings, rule PF-6 |
| C14 | Three overlapping history tables | Status history, activity log, audit log |
| C15 | Phase order has missing dependencies and unplaced features | Revised in IMPLEMENTATION_PLAN |
| C16 | Roles listed as database-driven but custom roles "in the future" while role management pages are required | Schema supports custom roles; management UI arrives in Phase 5 |
| C17 | "My performance" and "tasks assigned to me" across several workspaces | Dashboards are per workspace; personal tasks and notifications are global |
| C18 | "Invitation received" notification for people without accounts | Email always; in-app only if the account exists |
| C19 | "Notes" listed separately from description on personal tasks | Notes are the description field |
| C20 | `COOKIE_SECRET` listed but only used variables are allowed | Omit unless signed cookies are used |
| C21 | Fixed task statuses versus configurable workflows | **Decided:** statuses are per project (section 5A); each maps to a fixed category that the other rules use |

## 2. Accounts and workspaces

- **AC-1** Email is unique and stored lowercase.
- **AC-2** A verified email is required to create a workspace or accept an invitation. Unverified users can use personal tasks.
- **AC-3** Suspended or deactivated users lose access on their next request. Their history and assignments remain and are flagged.
- **AC-4** The last Owner of a workspace cannot deactivate their account until ownership is transferred or the workspace deleted.
- **AC-5** Accounts are never hard-deleted; the database refuses it. An erasure request anonymises personal fields and purges personal tasks.
- **WS-1** The creator becomes Owner. A workspace always has at least one active Owner.
- **WS-2** Only an Owner grants or removes the Owner role, or deletes the workspace. Deletion is soft, needs the workspace name typed, and is purged only after a retention period.
- **WS-3** Invitations expire after 7 days, are single-use, and require sign-in with the invited, verified email. Resending replaces the token.
- **WS-4** Inviting an existing active member is rejected. A removed member who accepts a new invitation reactivates the same membership, with new roles and no old project memberships.
- **WS-5** Membership states: Active, Suspended (temporary, keeps project memberships, cannot access or receive new work), Removed (rules PM-4 to PM-8 apply to every project).
- **WS-6** A member cannot change their own roles, and nobody can grant a permission they do not hold.
- **WS-7** A role is used only within its own workspace (or is a system role) and only at its own scope. A project role holds project permissions only; a workspace role may also hold project permissions, which then apply to every project.

## 3. Projects

- **PR-1** Visible to active project members, Owners and Admins.
- **PR-2** The creator becomes a project Manager.
- **PR-3** An Active project has at least one active Manager.
- **PR-4** Status transitions: Planning to Active or Cancelled; Active to On Hold, Completed or Cancelled; On Hold to Active or Cancelled; Completed to Active; Cancelled to Planning.
- **PR-5** Completing a project with open tasks needs confirmation and a reason. Tasks are not changed.
- **PR-6** No new tasks in Completed, Cancelled or archived projects. Archived projects are read-only.
- **PR-7** Archive and restore keep the status. Delete is soft, needs `project.delete`, and hides all children.
- **PR-8** Progress = completed tasks ÷ non-cancelled, non-deleted tasks. No tasks shows "no tasks", not 0%.

## 4. Project membership

- **PM-1** Only an active workspace member can be added.
- **PM-2** One membership row per member per project; re-adding reactivates it.
- **PM-3** Each member has exactly one project role.
- **PM-4** Removal shows a preview of open assignments first.
- **PM-5** Each open assignment must be resolved in the same request: reassign to another active member, or unassign. Otherwise nothing changes.
- **PM-6** Finished assignments, comments and history remain attributed to the removed member.
- **PM-7** The only Manager of an Active project cannot be removed or demoted without naming a replacement.
- **PM-8** Removal from the workspace applies PM-5 and PM-7 across all projects in one transaction.

## 5. Tasks

- **TK-1** A task belongs to one project for life. Moving between projects is out of scope for v1.
- **TK-2** Zero or more assignees. Only active project members whose workspace membership and account are active.
- **TK-3** Multi-assignment validates everyone first; one invalid entry rejects the request and the error lists each failure.
- **TK-4** Being a workspace Admin does not make someone assignable; they must be a project member.
- **TK-5** Assignee states: Pending, In Progress, Done. A user changes only their own state; a holder of `task.assign` may change others, with a reason.
- **TK-6** **Decided:** assignees finishing never completes the task. If the project setting is on and every active assignee is Done, a task in To Do or In Progress moves to In Review.
- **TK-7** Completing with unfinished assignees requires confirmation and a reason. Their states are not auto-marked Done.
- **TK-8** Reopening requires a reason and clears task completion. Assignee states stay unless explicitly reset; resetting clears that assignee's completion time.
- **TK-9** Every status change writes status history; every due-date change writes due-date history. Assignee, priority, description and other changes write activity.
- **TK-10** Concurrent edits are rejected on version mismatch.
- **TK-11** Delete is soft. Cancel is preferred for work that will not happen.
- **TK-12** Labels belong to one project. Dependencies stay within one project and must not form cycles (later phase).

Rules in this document that name a status (for example Completed, Cancelled or In Review) refer to the **category** of the task's status (section 5A).

### Default status transitions

| From | Allowed to |
|---|---|
| Backlog | To Do, In Progress, Cancelled |
| To Do | Backlog, In Progress, Blocked, Cancelled |
| In Progress | To Do, In Review, Blocked, Completed, Cancelled |
| In Review | In Progress, Blocked, Completed, Cancelled |
| Blocked | To Do, In Progress, Cancelled |
| Completed | In Progress (reopen) |
| Cancelled | Backlog |

These are the transitions a new project starts with. A reason is required for entering Blocked or Cancelled, reopening, and TK-7. Contributors with `task.update_own_status` may move their assigned tasks among To Do, In Progress, In Review and Blocked. Completing, cancelling and reopening need `task.change_status`. The Kanban board hides Cancelled by default and offers it as a filter; a refused drop returns the card.

## 5A. Project workflow configuration

The scope (items WF-1 to WF-7) is **decided**. The detail of each rule is proposed.

### Categories

| Category | Default status | Default colour | Meaning used by other rules |
|---|---|---|---|
| `BACKLOG` | Backlog | Slate | Open, not planned |
| `UNSTARTED` | To Do | Violet | Open, not started |
| `STARTED` | In Progress | Blue | Open, being worked on |
| `REVIEW` | In Review | Amber | Open, awaiting review |
| `BLOCKED` | Blocked | Red | Open, cannot proceed |
| `COMPLETED` | Completed | Green | Done; sets completion time |
| `CANCELLED` | Cancelled | Slate | Excluded from progress and performance |

Categories cannot be added or renamed.

### Rules

- **WF-1 Statuses.** Each project has its own statuses, created from the defaults in the same transaction as the project. It always has at least one live `COMPLETED` status, one live `CANCELLED` status and a default status.
- **WF-2 Create, edit, order.** A status has a name (1 to 40 characters, unique among live statuses in the project, ignoring case), category, colour and position. Name, colour, position and limit can change. Category cannot; create another status instead. A project has at most 20 live statuses.
- **WF-2a Archive.** Statuses are archived, never deleted. If tasks use the status, the request names a live replacement of the same category; tasks move in the same transaction with history. The default status and the last Completed or Cancelled status cannot be archived.
- **WF-3 Colours.** Chosen from the design palette (Slate, Violet, Blue, Teal, Amber, Red, Green), not free hex values, so both themes keep their contrast. The name is always shown with the colour.
- **WF-4 Transitions.** A task moves only along an allowed pair of from and to statuses. A new status has no transitions until they are added. Leaving a Completed status for an open one is a reopen (TK-8) and may only target Backlog, Unstarted or Started. Reasons are still required by category: entering Blocked or Cancelled, reopening, and TK-7.
- **WF-5 Default status.** New tasks get the project's default status, which must be in the Backlog or Unstarted category. A creator with `task.change_status` may choose another live status; the limit in WF-7 still applies.
- **WF-6 Permissions.** Editing the workflow needs `project.manage_workflow`. Changing a task's status needs `task.change_status`, or `task.update_own_status` on an assigned task when both statuses are Unstarted, Started, Review or Blocked **and** the transition is not marked managers only. Configuration can restrict contributors further but never grant more than this.
- **WF-7 Work-in-progress limits.** Optional whole number of 1 or more on an open status. It counts that project's non-deleted tasks in the status, whatever the board filter. Creating or moving a task into a full status is refused with `409 WIP_LIMIT_REACHED`. Lowering a limit below the current count is allowed; it only blocks new entries.
- **WF-8 Automatic review.** TK-6 targets the first live Review status in order. If there is none, the transition is not allowed, or the limit is reached, the task stays where it is and the assignee's change still succeeds.
- **WF-9 Safety.** Workflow edits send the workflow version (stale edits are refused), write activity, and are blocked in archived projects. Tasks left in a status with no outgoing transition are allowed, but the editor warns about it.

## 6. Dates and time

- **DT-1** Timestamps are stored in UTC.
- **DT-2** Start and due dates are calendar dates, never shifted by timezone, and sent as `YYYY-MM-DD`.
- **DT-3** A project task is overdue when its due date is before today **in the workspace timezone** and it is not Completed or Cancelled. Personal tasks use the user's timezone.
- **DT-4** Reminders are instants entered in the user's timezone.
- **DT-5** "Upcoming" means due within the next 7 days.

## 7. Personal tasks

- **PT-1** Visible only to the owner. No role, including Owner and platform operator, has an access path.
- **PT-2** Statuses: To Do, In Progress, Completed, Cancelled. Reopen returns to To Do.
- **PT-3** Recurrence: daily, weekly on chosen weekdays, monthly on a day, or yearly, with an interval and optional end. A day beyond the month's length uses the last day.
- **PT-4** Instances are generated on schedule regardless of completion, one per recurrence and date. After downtime only the latest missed instance is created.
- **PT-5** Editing a series affects future instances only. Deleting an instance does not recreate it; stopping the series is separate.
- **PT-6** Deleting a category leaves its tasks and recurring series uncategorised. The database clears the reference before the delete (DATABASE_SECURITY 7.3).

## 8. Comments and activity

- **CM-1** Reading follows task visibility; writing needs `task.comment`.
- **CM-2** Authors edit and delete their own comments. `comment.moderate` allows deleting others, never rewriting them.
- **CM-3** Edits keep the previous text. Deleted comments show a placeholder.
- **CM-4** Only active project members can be mentioned. Editing notifies newly added mentions only. Self-mentions do not notify.
- **CM-5** Attachments: allow-listed types, default limit 10 MB; uploader or Manager may delete.

## 9. Performance evaluation

Scores support a conversation. The UI states that they are not a measure of a person's overall worth.

- **PF-1** Reviews are monthly or quarterly, workspace-wide or for one project. One live review per reviewee, evaluator, scope and period.
- **PF-2** Nobody reviews themselves. A project Manager may review members of that project, using only that project's tasks. Owners and Admins may review anyone.
- **PF-3** Drafts are visible to the evaluator and holders of `performance.manage_reviews`, not the reviewee.
- **PF-4** The reviewee sees published reviews and may respond. Responses are append-only.
- **PF-5** Publishing freezes metrics, inputs, weights and methodology version. Later changes need `performance.manage_reviews` and a reason, store the previous version, and notify the reviewee.
- **PF-6** Quality comes from per-assignment ratings (1 to 5) on tasks. Collaboration and manager evaluation are 1 to 5 entries on the review. A rating maps to a score as `(rating - 1) × 25`.
- **PF-7** Weights are per workspace, versioned, and total 100. Defaults: quality 35, on-time 25, completion 20, collaboration 10, manager 10.

### Methodology v1

**Task set.** Assignments of the reviewee in scope whose effective due date or personal completion falls in the period. Cancelled and deleted tasks are excluded. Each task counts once, using the latest assignment. An assignment removed before it was done and before the due date is excluded; removed after the due date passed, it counts as not done.

**Share.** `w = contribution_weight` if set, otherwise `1 ÷ n`, where `n` is the number of counted assignees on the task. Explicit weights on one task may not exceed 1 in total.

**Effective due date.** The current due date, unless a date was changed after it had already passed; then the earliest date that was missed stands. Moving a deadline in advance is therefore fair to the assignee, and moving it afterwards does not erase lateness.

| Measure | Formula |
|---|---|
| Completion | Σw of assignments done by period end ÷ Σw of the task set |
| On time | Σw done on or before the effective date ÷ Σw of assignments that are due by period end or already done. Tasks without a due date are excluded |
| Quality | w-weighted mean of rating scores over rated assignments |
| Collaboration, manager | Mapped rating |
| Overall | Σ(weight × score) ÷ Σ(weight of available measures) |

A measure with no data is shown as "not available" and removed from the divisor. No overall score is shown when available weights total under 50. Assigned, completed, on-time, late, overdue counts and average completion time (assignment to personal completion) are shown as context and do not enter the score. A task completed while the person never marked their part done does not count as their completion, and the draft flags it for the evaluator.

Example: scores quality 80, on time 60, completion 90, collaboration unavailable, manager 75 give (35×80 + 25×60 + 20×90 + 10×75) ÷ 90 = **76.1**.

## 10. Notifications and reports

- **NT-1** Created for the events in spec section 13, never for the actor's own action.
- **NT-2** Preferences control in-app and email per type. Security emails cannot be disabled.
- **NT-3** Recipients are checked for access at delivery time.
- **NT-4** Due-soon fires once the day before; overdue once per due date.
- **RP-1** Exports contain only data the requester can see when the file is generated, are asynchronous, and expire after 24 hours.

## 11. Open questions

Defaults below apply unless you say otherwise.

| # | Question | Default |
|---|---|---|
| Q1 | Should suspending a workspace member force reassignment, as removal does? The approved plan said removal and deactivation behave alike; this draft treats deactivation as Removed and adds Suspended as a temporary state | Suspended keeps assignments |
| Q2 | Can any verified user create workspaces? | Yes |
| Q3 | Can contributors create tasks and assign themselves? | Create yes, assign no |
| Q4 | May a Manager see members' performance across other projects? | No |
| Q5 | Retention: deleted workspaces, login events, audit logs, notifications | 30 days, 90 days, 2 years, 180 days |
| Q6 | Email provider and storage provider for production | Generic SMTP and S3 |
| Q7 | Is a billing or plan limit needed in v1? | No, `plan` column only |
| Q8 | Interface languages | English only |
| Q9 | May anyone exceed a work-in-progress limit? | No override |
| Q10 | Can a workflow be copied between projects or set as a workspace default? | Not in v1 |
