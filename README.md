# WorkFlow CRM

Project and task management for one small team. Everyone has the same permissions.
*Working name, configurable with `APP_NAME` and `VITE_APP_NAME`.*

**Built so far:** sign-in and team members, projects (list, board, history), tasks
(assignees, priority, due date, checklist, comments), My Tasks and a dashboard.
Not built yet: notifications, attachments, recurring tasks, custom fields, calendar
view and performance reports.

## Requirements

- Node.js 24.15 or later
- Docker with Compose (for PostgreSQL)

## First-time setup

1. Copy `.env.example` to `.env` and set `POSTGRES_PASSWORD`.
2. Copy `backend/.env.example` to `backend/.env`. `db:setup` fills in the database
   passwords and secrets.

```sh
npm run setup          # install backend and frontend dependencies
npm run db:up          # start PostgreSQL on 127.0.0.1:5433
npm run db:setup       # database roles and migrations
npm run user -- create # the first account; members add the rest in the app
npm run dev:backend    # API on http://127.0.0.1:4000
npm run dev:frontend   # app on http://localhost:5173 (second terminal)
```

## Who sees what

- Every member sees and edits every project and its tasks.
- A project task can only be assigned to people on that project.
- Nobody can add themselves to a project or a task; a teammate has to.
- A task without a project is personal: only its creator and assignees see it.
- Archiving hides a task or project and keeps everything in it.
- Deleting is permanent and takes the checklist, comments, files and history with it. A project with a completed task cannot be deleted. Who deleted what stays in the audit log.
- Tasks can carry files (documents, images and zip, 10 MB each, 20 per task). They are stored in the database, so database backups include them. A reverse proxy in front of the API must allow request bodies of 10 MB.

## KPI

- Each project task is judged by its due date: finished on time (on or before that day), finished late, or overdue. A shared task counts for everyone on it.
- Personal and cancelled tasks are left out. Tasks without a due date are listed but not scored.
- The figures follow the tasks as they are now, so changing a due date or deleting a task changes them.

## Time and check-ins

- The database stores instants in UTC, and the app shows every time and date in Nepal time (`Asia/Kathmandu`). The server's own timezone does not matter.
- While the app is open and in use, it signals about once a minute. That gives each person's time in the app per day, first and last seen. It pauses after 5 minutes without input. Everyone on the team can see it.

## Meetings

- Meetings are recorded here, not held here. Anyone presses Start, then End, and ticks who attended. One meeting can be in progress at a time.
- Anyone can say ahead of time that they will miss a day, with a reason. A reason added after the meeting is marked as such. Past notices cannot be removed.

## Deadlines

- A deadline moves later only through Extend deadline, which needs a reason. The old date, new date, reason and who did it stay on the task or project.
- The new date is the deadline, including for the KPI. Finished tasks and completed projects cannot be extended. Nobody can extend a task assigned to them; a teammate has to.

## Accounts

- Members add each other on the Team page and sign in with an email or username.
- Five wrong passwords in a row lock an account until a teammate unlocks it.
- If everyone is locked out: `npm run user -- unlock <username>`.
- No email is sent. A teammate sets a new password for anyone who forgets theirs.

## Checks

```sh
npm run lint
npm run format:check
npm test              # database tests run in CI (INTEGRATION_DB=1)
npm run test:e2e
npm run build
```
