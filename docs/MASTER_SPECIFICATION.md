# MASTER PROJECT INSTRUCTION: BUILD A PROFESSIONAL PROJECT MANAGEMENT, TASK MANAGEMENT AND TEAM PERFORMANCE CRM

You are acting as a principal software architect, senior Node.js backend developer, senior React frontend developer, PostgreSQL database architect, UI/UX designer, application security engineer and QA engineer.

Your responsibility is to design and develop a complete, professional, secure, scalable and maintainable Project Management and Task Management SaaS application.

Do not treat this as a simple CRUD application.

Build a production-oriented business application with proper architecture, database relationships, business logic, authentication, authorization, security, user experience, testing and deployment practices.

You must think like an experienced engineering team building a commercial SaaS product.

---

# 1. PROJECT OVERVIEW

Build a web application that combines:

1. Project Management.
2. Team Management.
3. Task Management.
4. Personal To-do Management.
5. Employee Performance Evaluation.
6. Workspace and Organization Management.
7. Notifications and Activity Tracking.
8. Administrative Management.
9. Reporting and Analytics.

The application should allow organizations to manage their projects, assign employees to projects, create tasks inside projects, assign tasks to project members, track progress and evaluate team member performance.

Every user should also have an independent personal to-do list that works without being associated with any project.

The application must support multiple organizations/workspaces.

Each workspace must have completely isolated data.

A user may belong to multiple workspaces in the future.

A workspace can contain multiple users, projects, managers and members.

A project can contain multiple members.

A project can contain multiple tasks.

A task can have one or multiple assignees.

IMPORTANT BUSINESS RULE:

A project task can ONLY be assigned to active members of that particular project.

This restriction must be enforced at the backend and database level wherever practical. Never rely only on frontend validation.

The application must be designed so that it can eventually become a commercial SaaS product.

Project name: WorkFlow CRM (working name; make the application name configurable).

---

# 2. TECHNOLOGY STACK

Use the following technologies.

## Backend

- Node.js
- Express.js
- JavaScript (ES modules)
- PostgreSQL
- Prisma ORM
- REST API
- Zod for request validation
- Argon2id for password hashing
- JWT access tokens
- Rotating refresh token sessions
- Socket.IO for real-time notifications
- Pino or Winston for structured logging

## Frontend

- React
- Vite
- JavaScript
- Tailwind CSS
- React Router
- TanStack Query
- React Hook Form
- Zod
- Lucide React icons
- Recharts for analytics
- A suitable drag-and-drop library for Kanban boards
- A suitable date/calendar library

## Infrastructure

- PostgreSQL
- Nginx
- Linux VPS
- PM2 or systemd
- GitHub Actions for CI/CD
- S3-compatible object storage for file uploads
- Redis/BullMQ only when needed for background jobs and scaling

Do not introduce unnecessary infrastructure.

Keep the initial application deployable on a single Linux VPS.

Use JavaScript throughout the application. Do not introduce TypeScript.

Use the latest mutually compatible stable versions of dependencies when development begins. Avoid experimental packages.

---

# 3. DEVELOPMENT PHILOSOPHY

Follow these principles strictly:

1. Maintain clean MVC architecture.
2. Keep controllers thin.
3. Put business logic in service layers.
4. Keep database operations inside the data-access layer/services.
5. Keep validation separate from controllers.
6. Keep authorization separate from frontend UI logic.
7. Use reusable frontend components.
8. Avoid unnecessary code duplication.
9. Use meaningful naming conventions.
10. Use database transactions for multi-table operations.
11. Use proper error handling.
12. Implement pagination for collection endpoints.
13. Implement filtering and sorting.
14. Never trust frontend-supplied user IDs for authorization.
15. Never trust frontend-supplied workspace IDs without verifying membership.
16. Never expose sensitive database fields in API responses.
17. Never hardcode secrets.
18. Never use plaintext passwords or refresh tokens.
19. Never disable security controls to make development easier.
20. Avoid overengineering.

Before implementing a feature, understand its database relationships and business rules.

Do not create disconnected modules that do not integrate properly.

Do not implement fake functionality or nonfunctional buttons.

Do not use static mock data in production screens. Use mock data only during isolated UI prototyping and replace it with actual API integration.

---

# 4. APPLICATION ARCHITECTURE

Build the application using a modular MVC architecture.

Recommended backend structure:

backend/
  src/
    config/
      database.js
      env.js
      cors.js
      logger.js

    models/
      User.js
      Workspace.js
      WorkspaceMember.js
      Role.js
      Permission.js
      Project.js
      ProjectMember.js
      Task.js
      TaskAssignee.js
      PersonalTask.js

    controllers/
      auth.controller.js
      user.controller.js
      workspace.controller.js
      role.controller.js
      project.controller.js
      projectMember.controller.js
      task.controller.js
      personalTask.controller.js
      performance.controller.js
      notification.controller.js
      dashboard.controller.js

    services/
      auth.service.js
      user.service.js
      workspace.service.js
      permission.service.js
      project.service.js
      projectMember.service.js
      task.service.js
      taskAssignment.service.js
      personalTask.service.js
      performance.service.js
      notification.service.js
      dashboard.service.js
      audit.service.js

    routes/
      auth.routes.js
      user.routes.js
      workspace.routes.js
      role.routes.js
      project.routes.js
      task.routes.js
      personalTask.routes.js
      performance.routes.js
      notification.routes.js
      dashboard.routes.js
      index.js

    middleware/
      authenticate.js
      authorize.js
      workspaceContext.js
      validate.js
      rateLimiter.js
      errorHandler.js
      notFound.js
      requestLogger.js

    validators/
      auth.validator.js
      user.validator.js
      workspace.validator.js
      project.validator.js
      task.validator.js
      personalTask.validator.js
      performance.validator.js

    utils/
      apiResponse.js
      asyncHandler.js
      pagination.js
      date.js
      token.js

    jobs/
      reminders.job.js
      recurringTasks.job.js

    sockets/
      index.js
      notification.socket.js

    app.js
    server.js

  prisma/
    schema.prisma
    migrations/
    seed.js

  tests/
    unit/
    integration/
    authorization/
    security/

  .env
  .env.example
  .gitignore
  package.json

Frontend structure:

frontend/
  src/
    api/
      axios.js
      auth.api.js
      workspace.api.js
      project.api.js
      task.api.js
      personalTask.api.js
      performance.api.js
      notification.api.js

    assets/

    components/
      ui/
      layout/
      forms/
      tables/
      charts/
      dialogs/
      notifications/
      common/

    layouts/
      AuthLayout.jsx
      DashboardLayout.jsx

    pages/
      auth/
      dashboard/
      workspaces/
      projects/
      tasks/
      personal/
      team/
      performance/
      notifications/
      settings/
      admin/

    features/
      auth/
      workspace/
      project/
      task/
      personalTask/
      performance/
      notification/

    hooks/

    contexts/

    routes/

    utils/

    constants/

    App.jsx
    main.jsx

  index.html
  vite.config.js
  package.json

You may improve this structure if a better architectural decision is justified. Document any structural changes.

---

# 5. MULTI-WORKSPACE ARCHITECTURE

This is a multi-tenant SaaS application.

A workspace represents an organization or company.

Each workspace has:

- Name
- Slug
- Description
- Logo
- Owner
- Members
- Roles
- Permissions
- Projects
- Settings
- Subscription information (future-ready)

Users can belong to multiple workspaces.

A user must be able to switch between workspaces.

Every workspace-owned database record must be associated with the correct workspace either directly or through a strongly enforced parent relationship.

Implement strict tenant isolation.

A user must never access another workspace's data simply by changing an ID in an API request.

All database queries must be scoped using the authenticated user's authorized workspace context.

Consider PostgreSQL Row-Level Security as an additional defense-in-depth measure.

Do not treat RLS as a replacement for backend authorization.

Do not trust workspace IDs supplied by the frontend without validating workspace membership.

---

# 6. USER AUTHENTICATION

Implement:

- Registration
- Login
- Logout
- Refresh access token
- Forgot password
- Reset password
- Email verification
- User profile
- Update profile
- Change password
- Upload profile picture
- Session management
- Revoke individual sessions
- Revoke all sessions
- Account suspension
- Account deactivation
- Login history
- Last login information

Authentication requirements:

1. Hash passwords using Argon2id.
2. Never store plaintext passwords.
3. Use short-lived access tokens.
4. Use rotating refresh tokens.
5. Store only hashed refresh tokens in the database.
6. Detect refresh token reuse and revoke the affected token family.
7. Store refresh tokens in Secure, HttpOnly, appropriately configured SameSite cookies.
8. Keep access tokens in memory on the frontend.
9. Implement CSRF protection for cookie-authenticated state-changing requests.
10. Implement rate limiting for authentication endpoints.
11. Prevent account enumeration during password reset.
12. Use cryptographically secure random password reset tokens.
13. Store password reset token hashes, not plaintext tokens.
14. Make reset tokens single-use and short-lived.
15. Invalidate appropriate sessions after password changes.
16. Implement email verification.
17. Never log authentication secrets.

Optional future feature: MFA using TOTP.

---

# 7. ROLE-BASED ACCESS CONTROL (RBAC)

Implement database-driven roles and permissions.

Do not hardcode role names throughout controllers.

Default roles:

1. Super Admin
2. Workspace Admin
3. Project Manager
4. Member
5. Viewer

Implement the following tables:

- roles
- permissions
- role_permissions
- workspace_member_roles

Support custom roles in the future.

Example permissions:

Workspace:
- workspace.view
- workspace.update
- workspace.delete
- workspace.manage_members
- workspace.invite_members
- workspace.manage_roles

Users:
- user.view
- user.create
- user.update
- user.deactivate
- user.manage_roles

Projects:
- project.create
- project.view
- project.update
- project.delete
- project.archive
- project.manage_members
- project.manage_workflow

Tasks:
- task.create
- task.view
- task.update
- task.delete
- task.assign
- task.change_status
- task.comment
- task.attach_files

Performance:
- performance.view_own
- performance.view_team
- performance.evaluate
- performance.manage_reviews

Reports:
- report.view
- report.export

A project can have its own project-level role.

For example:

A user can be a Project Manager in Project A and an ordinary Member in Project B.

Workspace permissions and project-level permissions must be evaluated together.

Create reusable authorization middleware and permission service.

Never rely on frontend button visibility for authorization.

Always validate the actual resource being accessed.

---

# 8. PROJECT MANAGEMENT

Implement complete project CRUD.

Project fields:

- id
- workspace_id
- name
- description
- status
- priority
- start_date
- due_date
- created_by
- project_manager relationship
- created_at
- updated_at
- deleted_at

Project statuses:

- Planning
- Active
- On Hold
- Completed
- Cancelled
- Archived

Priority:

- Low
- Medium
- High
- Critical

Project features:

- Create project
- Edit project
- View project details
- Archive project
- Restore archived project
- Soft delete project
- Assign one or multiple project managers
- Add multiple project members
- Remove members
- Change project member roles
- Project overview
- Project progress
- Project task statistics
- Project activity timeline
- Project search
- Project filters
- Project pagination
- Project sorting

Project member assignment must use a junction table.

A workspace member must be active before being added to a project.

Prevent duplicate project membership.

Prevent cross-workspace membership.

When removing a project member, consider existing assignments and historical records.

Do not silently delete historical task assignments.

Implement a controlled reassignment or removal workflow.

---

# 9. TASK MANAGEMENT

Tasks are created inside projects.

Task fields:

- id
- project_id
- title
- description
- status
- priority
- start_date
- due_date
- estimated_hours
- created_by
- completed_at
- created_at
- updated_at
- deleted_at

Default task statuses (each project may configure its own; see section 9A):

- Backlog
- To Do
- In Progress
- In Review
- Blocked
- Completed
- Cancelled

Task priorities:

- Low
- Medium
- High
- Critical

Task functionality:

- Create task
- Edit task
- Delete task
- View task
- Assign one member
- Assign multiple members
- Remove assignees
- Change priority
- Change status
- Set due date
- Set start date
- Set estimated hours
- Add comments
- Upload attachments
- Add checklist items
- Add labels
- View task history
- Track status changes
- Search tasks
- Filter tasks
- Sort tasks
- Paginate tasks
- View tasks by assignee
- View overdue tasks
- View upcoming tasks

CRITICAL ASSIGNMENT RULE:

Only active members of the task's project can be assigned to that task.

Enforce this through:

1. Service-level validation.
2. Database relationship constraints where practical.
3. Database transactions.
4. Authorization checks.

When assigning multiple users, validate all users before creating any assignments.

If one assignment is invalid, reject the complete operation rather than creating partial assignments.

Use a task_assignees junction table.

Each task assignee must have an individual assignment record.

Track individual assignment status and completion timestamps.

A task assigned to multiple people must support individual contribution tracking.

Define task-level completion separately from individual assignee completion.

Do not automatically mark the entire task completed just because one assignee completes their work unless the configured workflow explicitly allows it.

Implement task status history.

Record:
- Previous status
- New status
- Changed by
- Changed at
- Reason, where applicable

Also track important changes to:
- Assignees
- Priority
- Due dates
- Description
- Other relevant fields

---

# 9A. PROJECT WORKFLOW CONFIGURATION

Amendment approved by the product owner on 2026-11-29. Delivered in Phase 8; its tables are created in Phase 2.

Each project has its own task workflow, shown in the project's Workflow tab.

Scope:

1. Configurable project task statuses.
2. Custom status creation, editing and ordering.
3. Status colors.
4. Allowed status transitions.
5. Default status for new tasks.
6. Permissions for changing task statuses.
7. Optional work-in-progress limits.

Requirements:

- A new project starts with the default statuses in section 9.
- Every status belongs to one fixed category, so that completion, overdue, progress and performance rules keep working with custom statuses.
- Only authorised project members may change the workflow.
- The server enforces transitions, status change permissions and work-in-progress limits.
- Changing the workflow must not lose tasks or status history.
- Personal tasks are not affected.

---

# 10. PERSONAL TO-DO MANAGEMENT

Every user must have an independent personal task system.

Personal tasks must not require a project.

Create a separate personal_tasks table.

Fields:

- id
- user_id
- title
- description
- status
- priority
- due_date
- reminder_at
- category_id, if categories are implemented
- completed_at
- created_at
- updated_at
- deleted_at

Features:

- Create personal task
- Edit personal task
- Delete personal task
- Complete task
- Reopen task
- Priority
- Due date
- Reminder
- Categories
- Notes
- Recurring tasks
- Today view
- Upcoming view
- Overdue view
- Completed history
- Calendar view
- List view
- Search and filtering

A user must only access their own personal tasks.

Workspace administrators must not automatically gain access to private personal tasks.

If an organization ever needs administrative access, implement an explicit, transparent policy rather than silently exposing personal data.

Recurring tasks must have well-defined recurrence rules and duplicate-prevention mechanisms.

---

# 11. TASK COMMENTS AND COLLABORATION

Implement task comments.

Features:

- Add comment
- Edit own comment
- Delete own comment
- Manager moderation where authorized
- Comment timestamps
- Author information
- Mention users
- Notify mentioned users
- Comment history for edited comments

Implement project activity timeline.

Track events such as:

- Project created
- Member added
- Member removed
- Task created
- Task assigned
- Task status changed
- Deadline changed
- Comment added
- Task completed
- Project archived

Use a centralized activity logging service.

---

# 12. PERFORMANCE EVALUATION SYSTEM

This is one of the application's major differentiating features.

Build a separate performance evaluation module.

Do not calculate employee performance solely by the number of completed tasks.

Track:

- Assigned tasks
- Completed tasks
- On-time tasks
- Late tasks
- Overdue tasks
- Completion rate
- Average completion time
- Task quality
- Manager evaluation
- Collaboration
- Individual contribution

Support configurable performance weights.

Initial suggested weights:

- Task quality: 35%
- On-time delivery: 25%
- Task completion: 20%
- Collaboration: 10%
- Manager evaluation: 10%

These values must be configurable rather than hardcoded.

Performance review features:

- Managers can evaluate project members.
- Reviews can be created monthly or quarterly.
- Reviews must have evaluation periods.
- Reviews must store individual criteria scores.
- Reviews must store written feedback.
- Reviews must identify the evaluator.
- Reviewed users must be able to view published reviews.
- Users can respond to reviews.
- Review edits must be audited.
- Published reviews must have controlled modification permissions.
- Historical reviews must remain available.
- Store score calculation methodology/version.
- Exclude cancelled tasks.
- Handle changed deadlines fairly.
- Avoid counting the same task repeatedly.
- Support tasks assigned to multiple members without giving every assignee an automatic full individual contribution score.

Use a separate performance_reviews table.

Use a performance_review_items table for individual criteria.

Performance metrics must be derived from historical task records and evaluation data.

Do not overwrite historical task records to produce new scores.

Do not present a numerical score as an objective measure of someone's overall value.

---

# 13. NOTIFICATION SYSTEM

Implement an in-app notification system.

Notification events:

- Added to workspace
- Added to project
- Assigned a task
- Task deadline approaching
- Task overdue
- Task completed
- Task reassigned
- New task comment
- Mentioned in comment
- Project deadline changed
- Performance review published
- Performance review response
- Invitation received

Requirements:

- Notifications stored in PostgreSQL.
- Read/unread status.
- Mark individual notification as read.
- Mark all as read.
- Notification pagination.
- Notification preferences.
- Real-time notifications using Socket.IO.
- Email notifications for important events.
- Secure socket room membership.
- Verify workspace and user authorization before joining rooms.

Never broadcast sensitive workspace data to unauthorized socket connections.

---

# 14. DASHBOARD AND ANALYTICS

Build a professional dashboard.

Workspace dashboard:

- Total projects
- Active projects
- Completed projects
- Total tasks
- Completed tasks
- Pending tasks
- Overdue tasks
- Upcoming deadlines
- Team workload
- Project completion statistics
- Recent activity

Personal dashboard:

- Tasks assigned to me
- Tasks due today
- Overdue tasks
- Completed tasks
- Upcoming tasks
- My personal to-do
- Recent notifications
- My performance overview

Project dashboard:

- Project progress
- Task counts by status
- Task priority distribution
- Member workload
- Upcoming deadlines
- Recent project activity

Use optimized database queries.

Do not fetch entire tables and calculate everything in the browser.

Use database aggregation where appropriate.

Avoid N+1 queries.

---

# 15. DATABASE DESIGN

Use PostgreSQL with Prisma ORM.

Use UUID primary keys.

Use proper foreign keys, indexes, unique constraints and transactions.

Use TIMESTAMPTZ for timestamps.

Use UTC for stored timestamps.

Use soft deletion for records that require historical retention.

Implement the following core tables:

IDENTITY:
- users
- user_sessions or refresh_tokens
- password_reset_tokens
- email_verification_tokens

WORKSPACES:
- workspaces
- workspace_members
- workspace_invitations

RBAC:
- roles
- permissions
- role_permissions
- workspace_member_roles

PROJECTS:
- projects
- project_members

TASKS:
- tasks
- task_assignees
- task_checklists
- task_comments
- task_attachments
- task_labels
- task_label_assignments
- task_status_history
- project workflow statuses
- project workflow status transitions
- task_activity_history
- task_dependencies

PERSONAL:
- personal_tasks
- personal_task_categories

PERFORMANCE:
- performance_reviews
- performance_review_items
- performance_review_responses
- performance_weight_configs

COMMUNICATION:
- notifications
- notification_preferences

AUDIT:
- activity_logs
- audit_logs

Every relationship must be properly defined in Prisma.

Use composite unique constraints and composite foreign keys where needed to prevent cross-workspace and cross-project relationships.

In particular:

- A project must belong to one workspace.
- A project member must belong to the same workspace as the project.
- A task must belong to a project.
- A task assignee must be a member of the same project as the task.
- A personal task must belong to one user.
- A performance review must belong to the appropriate workspace and reviewed user.

Use database migrations.

Never rely on Prisma schema definitions alone to guarantee business logic that requires additional database constraints.

Document any constraints that require custom SQL migrations.

Add indexes for frequently queried columns.

Important indexes include:

- projects(workspace_id, status)
- project_members(project_id, workspace_member_id)
- tasks(project_id, status)
- tasks(due_date)
- task_assignees(project_member_id)
- personal_tasks(user_id, status)
- notifications(user_id, is_read, created_at)
- activity_logs(workspace_id, created_at)

Use database transactions for:
- Creating projects with memberships.
- Assigning multiple task members.
- Removing members and handling their assignments.
- Publishing performance reviews.
- Rotating refresh tokens.
- Other multi-record operations.

Do not cascade-delete business history accidentally.

---

## Database security requirements

Amendment approved by the product owner on 2026-11-29. Delivered in Phase 2.

- Row-Level Security is required, enabled and forced on every workspace-owned and user-owned table.
- The application database role is not a superuser, cannot bypass Row-Level Security and owns no database objects. Migrations and background jobs use separate roles.
- Tenant keys, ownership keys and workflow status categories cannot be changed after creation.
- Integrity rules apply to every writer, including raw SQL, seeds and backfills.
- Database tests run as a restricted role and verify policies, triggers, grants and constraints directly.

---

# 16. REST API DESIGN

Use API versioning.

Base:

/api/v1

AUTH:
POST /auth/register
POST /auth/login
POST /auth/refresh
POST /auth/logout
POST /auth/logout-all
POST /auth/forgot-password
POST /auth/reset-password
POST /auth/verify-email

USERS:
GET /users/me
PATCH /users/me
PATCH /users/me/password
GET /users
GET /users/:id
PATCH /users/:id/status

WORKSPACES:
POST /workspaces
GET /workspaces
GET /workspaces/:id
PATCH /workspaces/:id
GET /workspaces/:id/members
POST /workspaces/:id/invitations
PATCH /workspaces/:id/members/:memberId

ROLES:
GET /roles
POST /roles
PATCH /roles/:id
DELETE /roles/:id
GET /permissions

PROJECTS:
POST /projects
GET /projects
GET /projects/:id
PATCH /projects/:id
DELETE /projects/:id
POST /projects/:id/archive
POST /projects/:id/restore

PROJECT MEMBERS:
GET /projects/:id/members
POST /projects/:id/members
PATCH /projects/:id/members/:memberId
DELETE /projects/:id/members/:memberId

TASKS:
POST /projects/:id/tasks
GET /projects/:id/tasks
GET /tasks/:id
PATCH /tasks/:id
PATCH /tasks/:id/status
DELETE /tasks/:id

PROJECT WORKFLOW:
GET /projects/:id/workflow
POST /projects/:id/workflow/statuses
PATCH /projects/:id/workflow/statuses/:statusId
POST /projects/:id/workflow/statuses/:statusId/archive
PUT /projects/:id/workflow/order
PUT /projects/:id/workflow/transitions

TASK ASSIGNMENTS:
GET /tasks/:id/assignees
POST /tasks/:id/assignees
DELETE /tasks/:id/assignees/:memberId

COMMENTS:
GET /tasks/:id/comments
POST /tasks/:id/comments
PATCH /comments/:id
DELETE /comments/:id

PERSONAL TASKS:
POST /personal-tasks
GET /personal-tasks
GET /personal-tasks/:id
PATCH /personal-tasks/:id
DELETE /personal-tasks/:id

PERFORMANCE:
GET /performance/me
GET /performance/users/:id
GET /performance/reviews
POST /performance/reviews
GET /performance/reviews/:id
PATCH /performance/reviews/:id
POST /performance/reviews/:id/publish

NOTIFICATIONS:
GET /notifications
PATCH /notifications/:id/read
POST /notifications/read-all

DASHBOARD:
GET /dashboard/workspace
GET /dashboard/personal
GET /dashboard/projects/:id

Implement additional endpoints when necessary.

Use consistent JSON response structures.

Success:

{
  "success": true,
  "message": "Operation successful",
  "data": {}
}

Error:

{
  "success": false,
  "message": "Readable error message",
  "code": "ERROR_CODE",
  "errors": []
}

Use correct HTTP status codes.

Support pagination, filtering, sorting and search.

Never expose stack traces or internal database errors to production clients.

---

# 17. SECURITY REQUIREMENTS

Security is mandatory.

Implement the following protections:

AUTHENTICATION:
- Argon2id password hashing.
- Secure access token lifecycle.
- Rotating refresh tokens.
- Refresh token reuse detection.
- Session revocation.
- Secure cookies.
- CSRF protection where applicable.
- Password reset token expiration.
- Email verification.
- Login rate limiting.

AUTHORIZATION:
- RBAC.
- Project-level permissions.
- Workspace-level isolation.
- Ownership validation.
- Resource-level authorization.
- IDOR/BOLA protection.
- Privilege escalation prevention.
- Secure multi-tenant queries.

API:
- Helmet.
- Strict CORS allowlist.
- Rate limiting.
- Zod validation.
- Request body size limits.
- Safe error handling.
- SQL injection prevention.
- XSS protection.
- CSRF protection.
- Input normalization.
- Secure file upload validation.

DATABASE:
- Restricted PostgreSQL user.
- No public database access.
- Encrypted backups.
- TLS connections.
- Foreign key constraints.
- Indexes.
- Audit logs.
- Transaction handling.
- Database connection limits.

FILES:
- Validate file content, not only extension.
- Restrict maximum upload size.
- Use randomized filenames.
- Store files outside public web root.
- Prevent path traversal.
- Use authorized downloads.
- Consider malware scanning.
- Never trust uploaded MIME types.

PRODUCTION:
- HTTPS.
- Secure environment variables.
- Dependency vulnerability scanning.
- Security headers.
- Structured logs.
- Monitoring.
- Backups.
- Restore testing.
- Graceful shutdown.
- Error tracking.

Do not log:
- Passwords.
- Access tokens.
- Refresh tokens.
- Reset tokens.
- Sensitive personal information.

Use OWASP recommendations as the baseline.

---

# 18. FRONTEND UI/UX REQUIREMENTS

The UI must look like a professional commercial SaaS application.

Design inspiration:

- Linear
- Asana
- ClickUp
- Notion
- Modern CRM dashboards

Do not copy their branding.

Create an original visual identity.

DESIGN PRINCIPLES:

- Clean and modern.
- Professional business interface.
- Minimal visual clutter.
- Consistent spacing.
- Excellent typography.
- Responsive layouts.
- Accessible components.
- Consistent colors.
- Proper loading states.
- Empty states.
- Error states.
- Skeleton loading.
- Confirmation dialogs.
- Toast notifications.
- Form validation.
- Keyboard accessibility.

Use Tailwind CSS.

Create reusable design-system components.

Suggested components:

- Button
- Input
- Textarea
- Select
- Checkbox
- Radio
- Modal
- Drawer
- Dropdown
- Tooltip
- Badge
- Avatar
- AvatarGroup
- DataTable
- Pagination
- Tabs
- Card
- StatCard
- ProgressBar
- DatePicker
- Calendar
- SearchInput
- ConfirmDialog
- Toast
- Skeleton
- EmptyState
- ErrorState

Support light and dark themes.

Persist the user's theme preference.

Support mobile, tablet and desktop.

The sidebar should collapse on smaller screens.

Do not make the interface look like a generic AI-generated dashboard.

Pay attention to alignment, spacing, visual hierarchy, typography and interaction details.

---

# 19. MAIN FRONTEND PAGES

Implement the following pages.

AUTHENTICATION:
- Login
- Registration
- Forgot password
- Reset password
- Email verification

WORKSPACE:
- Workspace selector
- Workspace creation
- Workspace settings
- Member management
- Invitations
- Role management

DASHBOARD:
- Overview
- Statistics
- Recent activity
- Upcoming deadlines
- Team workload

PROJECTS:
- Project list
- Create project
- Edit project
- Project details
- Project overview
- Project task list
- Project Kanban board
- Project workflow configuration
- Project calendar
- Project members
- Project activity

TASKS:
- Task list
- Task details
- Task creation
- Task editing
- Task assignment
- Comments
- Checklists
- Attachments
- History

PERSONAL:
- My tasks
- Today
- Upcoming
- Overdue
- Completed
- Personal categories
- Calendar

TEAM:
- Member directory
- Member details
- Member assigned projects
- Member task history
- Member workload

PERFORMANCE:
- My performance
- Team performance
- Performance reports
- Create evaluation
- Evaluation history
- Evaluation details
- Review responses

NOTIFICATIONS:
- Notification center
- Read/unread filters
- Notification preferences

ADMIN:
- Users
- Roles
- Permissions
- Workspace settings
- Audit logs
- Application settings

---

# 20. KANBAN BOARD

Build a professional Kanban board.

Columns follow the project's workflow statuses and order (section 9A). The default columns are:

- Backlog
- To Do
- In Progress
- In Review
- Blocked
- Completed

Requirements:

- Drag-and-drop tasks.
- Update task status through API.
- Optimistic UI updates with rollback on failure.
- Loading states.
- Task priority indicators.
- Assignee avatars.
- Due date indicators.
- Task labels.
- Task details drawer.
- Filters.
- Search.
- Sort.

Do not update the UI permanently if the server rejects a status change.

Validate permissions before changing status.

---

# 21. CALENDAR AND PROJECT TIMELINES

Implement calendar views.

Views:
- Month
- Week
- Day

Display:
- Task deadlines
- Project deadlines
- Personal reminders
- Upcoming activities

Support date filtering.

Use timezone-aware date handling.

Allow users to view dates in their preferred timezone.

Store timestamps in UTC.

Avoid timezone conversion bugs when handling date-only values such as project start dates.

Gantt charts and advanced task dependencies can be implemented in a later phase.

---

# 22. REPORTING AND EXPORTS

Implement reporting features.

Reports:

- Project progress
- Task completion
- Overdue tasks
- Member workload
- Member performance
- Monthly productivity
- Task priority distribution

Support:

- CSV export.
- PDF export where appropriate.
- Date filters.
- Workspace filters.
- Project filters.
- Member filters.

Ensure users can only export data they are authorized to view.

Do not generate huge exports synchronously inside ordinary HTTP requests.

---

# 23. BACKGROUND JOBS

Create a background processing architecture.

Initial jobs:

- Upcoming task reminders.
- Overdue task notifications.
- Recurring personal task creation.
- Invitation expiration.
- Cleanup of expired tokens.
- Scheduled performance calculations if needed.

Start with a simple PostgreSQL-backed solution or an appropriate scheduler for the initial scale.

Introduce BullMQ and Redis when actual queue requirements justify them.

Jobs must be idempotent.

Avoid duplicate notifications.

Log failures.

Implement retry policies for recoverable failures.

---

# 24. TESTING REQUIREMENTS

Use:

- Vitest or Jest.
- Supertest.
- React Testing Library.
- Playwright.

Implement:

UNIT TESTS:
- Permission service.
- Task assignment service.
- Project service.
- Performance calculations.
- Personal task service.
- Authentication utilities.

INTEGRATION TESTS:
- Registration.
- Login.
- Refresh token rotation.
- Workspace creation.
- Project creation.
- Project membership.
- Task creation.
- Multiple task assignment.
- Personal tasks.
- Performance reviews.

AUTHORIZATION TESTS:
- User cannot access another workspace.
- Member cannot modify another user's personal tasks.
- Non-member cannot access private project tasks.
- Non-project-member cannot be assigned to project tasks.
- Project manager cannot access unauthorized projects.
- Member cannot assign themselves administrator privileges.
- Deactivated users cannot continue using old sessions.

SECURITY TESTS:
- SQL injection attempts.
- Invalid tokens.
- Expired tokens.
- Refresh token reuse.
- Rate limits.
- Invalid file uploads.
- IDOR/BOLA.
- CSRF where applicable.
- XSS payloads.

END-TO-END TESTS:

Test complete workflows:

1. Register user.
2. Create workspace.
3. Invite another user.
4. Accept invitation.
5. Create project.
6. Add project members.
7. Create task.
8. Assign multiple project members.
9. Update task status.
10. Complete individual assignments.
11. Complete project task.
12. Create personal task.
13. Evaluate a team member.
14. View performance report.

Never consider a feature complete merely because the page renders.

---

# 25. DATABASE SEEDING

Create a development seed script.

Seed:

- One development workspace.
- One Super Admin or initial workspace owner.
- One Workspace Admin.
- Two Project Managers.
- Several Members.
- Default roles.
- Default permissions.
- Role-permission mappings.
- Sample projects.
- Sample project members.
- Sample tasks.
- Sample personal tasks.
- Sample notifications.

Use environment variables for seed credentials.

Never create default production passwords.

Make seed operations safe to rerun without creating duplicates.

---

# 26. ENVIRONMENT CONFIGURATION

Create a complete .env.example.

Include configuration for:

NODE_ENV
PORT
DATABASE_URL
FRONTEND_URL
BACKEND_URL
JWT_ACCESS_SECRET
REFRESH_TOKEN_PEPPER
COOKIE_SECRET
CSRF_SECRET
SMTP_HOST
SMTP_PORT
SMTP_USER
SMTP_PASSWORD
EMAIL_FROM
STORAGE_ENDPOINT
STORAGE_BUCKET
STORAGE_ACCESS_KEY
STORAGE_SECRET_KEY
LOG_LEVEL

Only include variables that are actually used.

Validate environment variables at application startup.

Fail fast if required production variables are missing or insecure.

Never commit .env files.

---

# 27. DEPLOYMENT

Prepare the application for Linux VPS deployment.

Frontend:
- Build using Vite.
- Serve static files through Nginx.

Backend:
- Run Node.js through PM2 or systemd.
- Configure production environment.
- Enable graceful shutdown.

Database:
- Install PostgreSQL.
- Restrict network access.
- Create restricted database user.
- Run Prisma migrations.
- Configure automated backups.

Nginx:
- HTTPS.
- Reverse proxy.
- Frontend static files.
- API proxy.
- WebSocket proxy.
- Appropriate request size limits.
- Security headers.
- Gzip or Brotli where appropriate.

CI/CD:
- GitHub Actions.
- Run tests.
- Build frontend.
- Check backend.
- Deploy only after successful verification.
- Run migrations through a controlled deployment step.

Provide complete deployment documentation.

---

# 28. DOCUMENTATION

Create these documentation files:

README.md
docs/ARCHITECTURE.md
docs/DATABASE.md
docs/API.md
docs/AUTHENTICATION.md
docs/AUTHORIZATION.md
docs/SECURITY.md
docs/DEPLOYMENT.md
docs/DEVELOPMENT.md
docs/TESTING.md
docs/BUSINESS_RULES.md
docs/CHANGELOG.md

Document:

- Project architecture.
- Installation instructions.
- Environment configuration.
- Database relationships.
- Database migrations.
- API endpoints.
- Authentication.
- Permissions.
- Business rules.
- Testing.
- Deployment.
- Backup and recovery.

Maintain an implementation status document.

---

# 29. PERFORMANCE AND SCALABILITY

Implement sensible performance practices:

- Database indexing.
- Pagination.
- Efficient joins.
- Avoid N+1 queries.
- Query optimization.
- Connection pooling.
- Lazy loading.
- Frontend code splitting.
- Caching only where beneficial.
- Optimized dashboard aggregations.
- Proper database transactions.
- Efficient file delivery.

Do not introduce premature microservices.

Keep the application as a well-structured modular monolith.

The architecture should allow modules to be separated later if actual scale requires it.

---

# 30. STRICT DEVELOPMENT WORKFLOW

THIS SECTION IS EXTREMELY IMPORTANT.

Do not attempt to generate the entire application in one response.

Work in controlled phases.

Before writing code:

STEP 1:
Inspect the existing repository.

If it is empty, initialize the project.

If it contains existing code, understand it before making changes.

Never delete existing project files without a clear reason and approval.

STEP 2:
Create a detailed implementation plan.

STEP 3:
Create the database ER diagram.

STEP 4:
Create the complete Prisma schema.

STEP 5:
Review all database relationships and constraints.

STEP 6:
Create the backend and frontend architecture.

STEP 7:
Document the development phases and dependencies.

Then start implementation.

PHASE 1: Project initialization and infrastructure.

PHASE 2: Database schema and migrations.

PHASE 3: Authentication and sessions.

PHASE 4: Workspace management.

PHASE 5: RBAC and permissions.

PHASE 6: Project management.

PHASE 7: Project memberships.

PHASE 8: Task management, assignments and project workflow configuration.

PHASE 9: Personal task management.

PHASE 10: Comments, checklists and history.

PHASE 11: Performance evaluation.

PHASE 12: Notifications.

PHASE 13: Dashboard and analytics.

PHASE 14: Advanced frontend features.

PHASE 15: Security testing and production deployment.

For every phase:

1. Explain what will be implemented.
2. List the files that will be created or modified.
3. Implement the functionality.
4. Run relevant database migrations.
5. Run linting.
6. Run tests.
7. Fix errors.
8. Verify frontend/backend integration.
9. Update documentation.
10. Update the implementation status.

Do not proceed to the next phase if the current phase has critical unresolved errors.

Do not claim that something works unless you have actually verified it.

If a command fails, investigate and fix the underlying issue.

Do not silently skip tests.

Do not replace proper functionality with temporary hardcoded implementations.

If you encounter an architectural decision that significantly affects the database or business logic, explain the alternatives and choose the most maintainable option.

Ask me for approval before destructive database operations, major architectural changes or actions that could remove existing user data.

You can make ordinary implementation decisions independently.

---

# 31. DEFINITION OF DONE

A feature is complete only when:

- Database schema exists.
- Required migrations exist.
- Backend service exists.
- API endpoint exists.
- Authentication is enforced.
- Authorization is enforced.
- Input validation exists.
- Error handling exists.
- Frontend interface exists.
- API integration works.
- Loading state exists.
- Error state exists.
- Empty state exists where appropriate.
- Relevant tests pass.
- Documentation is updated.

The application must not contain:
- Dead buttons.
- Fake API calls.
- Unprotected administrative endpoints.
- Hardcoded secrets.
- Unvalidated input.
- Unscoped multi-tenant queries.
- Inconsistent API responses.
- Broken responsive layouts.
- Unhandled asynchronous errors.
- Silent failures.

---

# 32. FINAL INSTRUCTION

I want the highest quality implementation you can reasonably produce.

Think carefully before coding.

Prioritize:
1. Correct architecture.
2. Correct database design.
3. Security.
4. Business logic.
5. Maintainability.
6. User experience.
7. Testing.
8. Performance.
9. Scalability.

Do not sacrifice security or data integrity to save development time.

Do not overcomplicate simple features.

Build a modular monolith with clean separation of responsibilities.

Use real database relationships and enforce business rules.

Make the UI polished and professional.

Make the backend secure and maintainable.

Make the frontend responsive and intuitive.

Make the application ready for future commercial SaaS development.

YOUR FIRST TASK:

Do not immediately start implementing every feature.

First inspect the repository and produce:

1. Your proposed final architecture.
2. Complete database ER diagram.
3. Complete Prisma schema proposal.
4. Table-by-table relationship explanation.
5. RBAC permission matrix.
6. Complete API module structure.
7. Backend and frontend folder structure.
8. Security architecture.
9. Development phase breakdown.
10. Potential architectural risks and recommended solutions.

Then explain your decisions and begin Phase 1 after the architecture has been reviewed.

Remember: Build a real, integrated application, not just a collection of disconnected CRUD screens.