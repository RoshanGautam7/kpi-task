# WorkFlow CRM: Implementation Status

Last updated: 2026-11-30

**Current state:** design approved. Phases 1 to 3 are **not complete**. Phase 3 (accounts and sessions) was approved on 2026-11-30 while Phases 1 and 2 still had open items; its core was verified locally on 2026-11-30. **The database test suite is unreliable: the test process intermittently crashes** (Phase 3 open item 1).

## Design deliverables

| Item | Status | Location |
|---|---|---|
| Requirements analysis and conflicts | Drafted | BUSINESS_RULES section 1 |
| Architecture, API map, folders, risks | Drafted | ARCHITECTURE |
| ER diagram, table relationships | Drafted | DATABASE sections 2 and 3 |
| Prisma schema | Drafted, validates | DATABASE section 9 |
| Custom SQL and RLS | Drafted here; implemented and tested in Phase 2 | DATABASE section 6 |
| RBAC matrix, isolation, security | Drafted | SECURITY |
| Phase plan | Drafted | IMPLEMENTATION_PLAN |

## Phases

| # | Phase | Status |
|---|---|---|
| 1 | Project initialisation | Implemented, verification pending |
| 2 | Database and isolation | Implemented, verified locally; CI pending |
| 3 | Authentication and sessions | In progress: core verified locally; test crash and other items open |
| 4 | Workspaces and RBAC core | Not started |
| 5 | Role management | Not started |
| 6 | Projects | Not started |
| 7 | Project members | Not started |
| 8 | Tasks, assignments, Kanban | Not started |
| 9 | Personal tasks | Not started |
| 10 | Comments, checklists, attachments | Not started |
| 11 | Performance | Not started |
| 12 | Notifications | Not started |
| 13 | Dashboards, reports, exports | Not started |
| 14 | Calendar, team, polish | Not started |
| 15 | Hardening and deployment | Not started |

## Verification log

| Date | Check | Result |
|---|---|---|
| 2026-11-29 | `prisma format` and `prisma validate` (7.10.1) on the proposed schema, outside the repository | Passed |
| | Client generation, migrations, custom SQL, RLS, triggers | Not run |
| 2026-11-29 | `npm run setup` (clean install, three further repeats) | Passed |
| | `lint`, `format:check`, `build` | Passed |
| | `npm test` | Passed: 41 backend, 21 frontend. One earlier run reported 32 of 36 backend tests; not reproduced in over 20 reruns, cause unknown |
| | `test:db` | Passed: 2, on a temporary PostgreSQL **17.5** cluster, not the PostgreSQL 18 container |
| | `test:e2e` | Passed: 18, desktop and mobile, same temporary database |
| | Live API: ready, database stopped (503, still live), restarted | Passed |
| | Log search for database password and query token | None found |
| | Invalid production configuration | Failed at first (stack trace printed the URL); fixed, regression tests added, passes |
| | `npm run audit` | 0 vulnerabilities, after overriding `effect` to 3.22.5 |
| | `docker compose config`; CI file format | Parsed only |
| | `npm run db:up` and the container | **Not run** |
| | CI workflow on GitHub | **Not run** |
| 2026-11-29 | Docker Desktop 4.27.1 (engine 25.0.2) now working. `npm run db:up`: new volume, container healthy on `127.0.0.1:5433` | Passed |
| | PostgreSQL **18.7**: `workflow_dev` and `workflow_test` exist; password login over TCP; wrong password refused | Passed |
| | `test:db` against the container | Passed: 2 |
| | `test:e2e` against the container, desktop and mobile | Passed: 18 |
| | `db:down` then `db:up`: same volume and database cluster | Passed |
| | Live API: ready, database down (`/readyz` 503, `/healthz` 200), ready again; no database password in the log | Passed |
| | `dev:backend` and `dev:frontend` start and respond | Passed |
| | `lint`, `format:check`, `build`; `npm test` (41 backend, 21 frontend); `audit` (0 vulnerabilities) | Passed |
| 2026-11-29 | Visual direction revised ([DESIGN](DESIGN.md)): new tokens, collapsible sidebar, project and board components, `/styleguide/project`. No backend change, no new dependency | Implemented |
| | `lint`, `format:check`, `build`; sample data absent from the production build | Passed |
| | `npm test` | Passed: 41 backend, 29 frontend |
| | `test:e2e` (PostgreSQL 18 container). First run: 5 failed, board caused horizontal page scroll; fixed | Passed: 23, 1 skipped by design (tablet check runs on desktop only) |
| | Colour token contrast, 24 pairs per theme (text 4.5:1, form borders 3:1) | Passed |
| | Screen-reader and manual keyboard review | **Not run** |
| 2026-11-29 | Project Workflow Configuration added to the specification (9A), business rules (5A), database, security, architecture, plan, roadmap and design documents. Planned for Phase 8, tables in Phase 2. No code change | Documented, rules awaiting approval |
| | `prisma validate` (7.10.1) on the amended proposed schema, outside the repository | Passed |
| | Amended custom SQL and constraints | **Not run** |
| 2026-11-29 | Schema review of the proposed design: generated SQL applied to a disposable PostgreSQL 18; 33 probes correct, 25 gaps; RLS on 1 of 31 workspace tables | Failed review |
| 2026-11-29 | Database security design written ([DATABASE_SECURITY](DATABASE_SECURITY.md)) to address the review. Documentation only; its SQL is **not executed or tested**; Prisma schema and code unchanged | Awaiting approval |
| 2026-11-29 | Phase 2 implemented: schema, three migrations, database roles, RLS on 37 tables, triggers, constraints, system seed, context wrapper, startup role check. Local development database only | Implemented |
| | `db:setup` on `workflow_dev`, then rerun | Passed; second run applied nothing |
| | `test:db` as `wf_test` on PostgreSQL 18.7 | Passed: 392. Earlier runs failed 27 (stale Prisma client, test errors), then 3 (order-dependent tests); fixed, then 8 ordered and 4 shuffled clean runs |
| | Catalogue checks against `workflow_dev` | No differences |
| | API start with a superuser connection | Refused |
| | `lint`, `format:check`, `build`, `audit`; `npm test` (41, 29); `test:e2e` (23, 1 skipped) | Passed |
| | Updated CI workflow | **Not run** |
| 2026-11-30 | Phase 3: registration, verification, sign-in, rotation, CSRF, rate limits, password reset and change, session list and revocation, sign-in history, email outbox, screens. New dependency: `react-hook-form` | Implemented |
| | `lint`, `format:check`, `build`, `audit` (0 vulnerabilities) | Passed |
| | `npm test` | Passed: 84 backend, 45 frontend |
| | `test:db` on the PostgreSQL 18 container, three consecutive final runs | Passed: 479 |
| | `test:e2e`, desktop and mobile, reusing running dev servers | Passed: 25, 1 skipped by design |
| | Real SMTP delivery; CI; screen-reader review | **Not run** |
| 2026-11-30 | Verification pass. New tests found two defects: simultaneous reset or verification requests left several usable links; a refresh finishing after sign-out showed the user as signed in. Both fixed | Fixed, regression tests pass |
| | Separate API on port 4100, real rate limits, role `wf_app`: 33 HTTP and database checks (lifecycle, cookies, CSRF, origin, rotation, reuse, revocation, verification, reset, limits, forced RLS on 37 tables, stored hashes, no secrets in a trace log) | Passed |
| | Failed sign-in median time, 5 samples: existing account 96 ms, unknown 84 ms | Observed |
| | SMTP delivery to a minimal local test server | Passed |
| | `lint`, `format:check`, `build`, `audit` (0 vulnerabilities), `prisma validate` | Passed |
| | `npm test` | Passed: 85 backend, 46 frontend |
| | `test:db` (495 tests), six consecutive full runs | **3 passed, 3 failed**: worker process crashed (exit 3221226505). Every test that finished passed |
| | Authentication tests only: 12 runs default; 10 with `--no-maglev`; 10 with `--liftoff-only` | Crashed in **8 of 12**, 1 of 10, 3 of 10 |
| | `backend/.stress.mjs` in plain Node: 300 rounds in each of 5 modes, then 15 fresh processes in each of 4 modes | No crash |
| | `test:e2e`, desktop and mobile, against running dev servers. First run: 1 failure from a race in the test itself; test fixed | Passed: 25, 1 skipped by design |
| | One more full `test:db` run after the status update | **Failed**: two worker crashes (`account.test.js`, `integrity.test.js`), 350 of 495 completed. In total, 3 of the last 7 full runs passed |
| | CI; real mail provider; clean install; screen-reader review | **Not run** |

## Phase 3 open items

1. **Blocker:** the database test process crashes intermittently on Windows (Node 24.15.0, exit 3221226505, a native crash with no JavaScript error). Seen in authentication test files and in the Phase 2 files `isolation.test.js` and `integrity.test.js`. Cause unknown. It was not reproduced outside Vitest, which does not prove the API is unaffected. Disabling V8 compilers made it less frequent in small samples but did not remove it. Next: try another Node 24 release and run on Linux. The unexplained `npm test` failure on 2026-11-29 may be related; not established.
2. Not built: profile update, avatar upload and storage adapter, account deactivation, platform suspension endpoint (suspended status itself is enforced).
3. Not built: progressive delay on rate limits, recording of rate-limited sign-ins, `job_runs` records, purge of expired tokens.
4. Rate limits are held in memory: valid for one API instance and reset on restart.
5. Mail has never been sent through a real provider.
6. CI has never run, so Linux is unverified.
7. `backend/.stress.mjs`, a temporary crash reproduction script, is kept while item 1 is open.

## Phase 2 open items

1. CI has never run, and nothing is committed.
2. Phase 1, which Phase 2 depends on, is not complete.
3. The catalogue snapshot (`backend/tests/database/catalogue.snapshot.txt`) was generated by the implementation and awaits review.
4. Production role bootstrap is untested. Decisions D1, D2 and D6 remain open (DATABASE_SECURITY section 10).

## Phase 1 open items

1. GitHub repository not yet provided; CI is unverified. Secret scanning is to be enabled there.
2. Revised visual direction awaits approval (`/styleguide`, `/styleguide/project`).
3. No commits, by instruction, so a clean-checkout run is untested.
