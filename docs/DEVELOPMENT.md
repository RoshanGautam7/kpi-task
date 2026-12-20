# Development

## First-time setup

1. Install Node.js 24.15 or later and Docker Desktop.
2. Copy `.env.example` to `.env` and set `POSTGRES_PASSWORD` to a random value (letters and digits).
3. Copy `backend/.env.example` to `backend/.env`. Step 6 fills in the database connections.
4. Optionally copy `frontend/.env.example` to `frontend/.env`.
5. Run `npm run setup`.
6. Run `npm run db:up`, then `npm run db:setup`. This creates the database roles, writes their connection strings into `backend/.env` and applies the migrations. It never drops existing data.
7. For browser tests, once: `cd frontend && npx playwright install chromium`.

`.env` files are ignored by git. Never commit them.

## Commands

Run from the project root.

| Command | Does | Needs database |
|---|---|:-:|
| `npm run setup` | Installs both applications from lockfiles and generates the Prisma client | |
| `npm run db:up` / `npm run db:down` | Starts or stops PostgreSQL (data is kept) | |
| `npm run db:setup` | Roles, connection strings and migrations (local; safe to rerun) | yes |
| `npm run db:migrate` | Applies pending migrations | yes |
| `npm run dev:backend` | API with reload | for readiness |
| `npm run dev:frontend` | Vite dev server | |
| `npm run lint` | ESLint | |
| `npm run format:check` | Prettier check | |
| `npm test` | Unit, integration, security and component tests | |
| `npm run test:db` | Builds a temporary database, tests as the restricted role, removes it | yes |
| `npm run test:e2e` | Playwright, desktop and mobile; starts both apps | yes |
| `npm run build` | Frontend production build | |
| `npm run audit` | Dependency vulnerability report | |

To format files: `npm run format --prefix backend` or `--prefix frontend`.
System permissions and roles are seeded by a migration. After changing `schema.prisma`, run `npm run prisma:generate --prefix backend` and restart the API.

## Environment variables

| Variable | Where | Notes |
|---|---|---|
| `POSTGRES_PASSWORD` | `.env` | Local database container |
| `NODE_ENV` | backend | Required: `development`, `test` or `production` |
| `PORT` | backend | Default 4000. The Vite proxy and browser tests assume 4000 |
| `APP_NAME` | backend | Default "WorkFlow CRM" |
| `DATABASE_URL` | backend | Required, role `wf_app`. Production needs a non-example password of 16 or more characters |
| `MIGRATION_DATABASE_URL` | migrations | Role `wf_migrator`; never given to the running API |
| `WORKER_DATABASE_URL` | jobs | Required. Role `wf_worker`; sends queued email |
| `DB_SUPERUSER_URL`, `DB_NAME` | `db:setup` | Needed only outside the local container |
| `FRONTEND_URL` | backend | Required origin for CORS; `https` in production |
| `LOG_LEVEL` | backend | Default `info` |
| `JWT_ACCESS_SECRET`, `REFRESH_TOKEN_PEPPER`, `CSRF_SECRET`, `MAIL_ENCRYPTION_KEY` | backend | Required, 32 or more characters, all different. `db:setup` generates them locally |
| `MAIL_TRANSPORT` | backend | `file` (default, writes to `backend/.mail/`) or `smtp`; production requires `smtp` |
| `MAIL_FROM`, `SMTP_URL` | backend | Sender; SMTP address, required for `smtp` |
| `TEST_DATABASE_URL`, `TEST_ADMIN_DATABASE_URL` | tests | Roles `wf_test` and `wf_migrator`; required for `test:db` |
| `VITE_APP_NAME` | frontend | Public. Keep equal to `APP_NAME` |
| `API_PROXY_TARGET` | frontend | Default `http://127.0.0.1:4000` |

## Endpoints

| Endpoint | Meaning |
|---|---|
| `GET /healthz` | Process is running |
| `GET /readyz` | Database is reachable; `503 NOT_READY` otherwise |

Both are public by design. Account endpoints are listed in [AUTHENTICATION](AUTHENTICATION.md).

## Design review

In development, `http://localhost:5173/styleguide` shows the colour tokens and components, and `/styleguide/project` shows the full project layout with sample data. Both are excluded from production builds. See [DESIGN](DESIGN.md).

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `Unsafe database role` at startup | `DATABASE_URL` uses a superuser or owner. Run `npm run db:setup` |
| `Invalid environment configuration` | The message names each variable to fix |
| Database password rejected | The password is fixed when the volume is first created. Restore the old value, or ask before removing the volume (this deletes local data) |
| Port 5173 in use | Stop the other process; the port is strict because CORS depends on it |
| Port 5432 in use | Expected on machines with PostgreSQL installed; the container uses 5433 |
| All Vitest suites fail with `reading 'config'` | Run through the npm scripts, which correct a lower-case Windows drive letter |

## Pinned tooling notes

- **Prisma 7.10.1.** npm's `latest` tag points to an 8.0 pre-release; do not upgrade to it.
- **`effect` override** in `backend/package.json`: Prisma's config package pins a version with a published vulnerability. Remove the override when Prisma ships a fixed one.
- **ESLint 9.39.5** is past its support window. It stays because `eslint-plugin-jsx-a11y` does not declare support for ESLint 10.
