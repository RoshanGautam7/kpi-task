# WorkFlow CRM: Security, Isolation and Authorisation

Status: design. Authentication (section 1) is largely implemented; see [AUTHENTICATION](AUTHENTICATION.md). The rest is not implemented unless the status log says so. Baseline: OWASP ASVS Level 2 and the OWASP API Security Top 10.

## 1. Authentication

| Item | Design |
|---|---|
| Password hashing | Argon2id, start at 64 MiB, 3 iterations, parallelism 1; tune on the VPS; rehash on login when parameters change |
| Password policy | 10 to 128 characters, reject common passwords, no composition rules |
| Access token | JWT, 10 minutes, fixed algorithm, issuer and audience checked; claims limited to user ID and session ID; memory only |
| Per request | Session not revoked and user active, read from the database |
| Refresh token | 256-bit random; stored as HMAC-SHA-256 with `REFRESH_TOKEN_PEPPER`; 14 days idle, 30 days absolute |
| Refresh cookie | `HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth` with `__Secure-` prefix |
| Reset and verification tokens | Random, hashed, single use; 30 minutes and 24 hours; sent in the URL fragment so they stay out of server logs |
| Password change | Revokes all other sessions. Reset revokes all |
| Login history | `login_events`, with the user's own view |

### Rotation and reuse

1. Lock the token row.
2. Unused and valid: mark used, issue a successor.
3. Used within the last 10 seconds, successor still unused, same user agent: return `409 REFRESH_RACE` and issue nothing. The browser already holds the new cookie and retries.
4. Any other reuse: revoke the session, audit it, email the user.

The client also single-flights refresh and coordinates tabs with the Web Locks API.

### CSRF

Business endpoints authenticate with the `Authorization` header, which browsers do not attach automatically. Only auth endpoints rely on the cookie. Those require a signed double-submit token (`CSRF_SECRET`, bound to the session) in `X-CSRF-Token` and an `Origin` matching the allow-list. Login and registration check `Origin`.

### Enumeration and abuse

- Registration, login failure, forgot password and resend verification give the same message and comparable timing whether or not the account exists. Registering an existing email sends that owner a notice.
- Rate limits by IP and by account on auth routes, with progressive delay and no permanent lockout. Separate limits for invitations, uploads, exports and search.
- Limits are held in memory, valid only for one instance. Nginx adds a coarse limit.

## 2. Tenant isolation

Five layers, each assumed to fail sometimes:

1. **Context middleware** resolves `:workspaceId` to the caller's active membership, or returns 404.
2. **Repositories** require a context object and filter by `workspace_id`; there is no unscoped lookup by ID.
3. **Policies** check the actual resource and its project.
4. **Composite foreign keys** stop cross-tenant and cross-project links.
5. **RLS** limits rows even if a filter is missing.

Leak paths that need their own tests:

| Path | Control |
|---|---|
| Raw SQL (search, dashboards) | Runs inside the tenant wrapper, parameterised only |
| IDs in bodies (assignees, labels, parents) | Looked up within workspace and project before use |
| Background jobs on the bypass role | Each query scopes explicitly; small reviewed repository set |
| Sockets | Per-user rooms; recipients checked at send; disconnect on revocation |
| Exports and downloads | Authorised again at generation and at download |
| Frontend cache | Keys include workspace ID; cleared on switch and logout |
| Counts, autocomplete, error messages | Same scoping; no existence hints |
| Global tables without RLS (`users`, sessions, tokens) | Narrow repositories; member responses select an allow-list of fields |

RLS does not protect against a compromised application setting an arbitrary workspace ID, and does not enforce project privacy.

Database roles, grants, context handling and every policy are specified in [DATABASE_SECURITY](DATABASE_SECURITY.md). The application connects only as `wf_app`, which has no `BYPASSRLS` and owns nothing, and refuses to start otherwise.

## 3. Authorisation

### Algorithm

```
authorise(user, workspace, permission, resource):
  require user active and session valid
  member := active membership of user in workspace      else 404
  W := permissions of the member's workspace roles
  if permission is workspace-scoped:  return permission in W
  project := resource's project, loaded within workspace else 404
  P := permissions of the active project membership (empty if none)
  if "project.view_all" not in W and no active project membership: 404
  E := W ∪ P
  if member's only workspace role is Viewer: E := E ∩ read-only set
  require permission in E                                else 403
  apply resource rules (ownership, assignment, state)    else 403 or 409
```

A project-scoped permission held through a **workspace** role applies to every project. Role names never appear in controllers.

### Workspace roles

● granted, blank not granted.

| Permission | Owner | Admin | Project Mgr | Member | Viewer |
|---|:-:|:-:|:-:|:-:|:-:|
| workspace.view | ● | ● | ● | ● | ● |
| workspace.update | ● | ● | | | |
| workspace.delete | ● | | | | |
| workspace.manage_members | ● | ● | | | |
| workspace.invite_members | ● | ● | | | |
| workspace.manage_roles | ● | ● | | | |
| user.view (directory) | ● | ● | ● | ● | ● |
| user.create (reserved; invitations use workspace.invite_members) | ● | ● | | | |
| user.update (member profile) | ● | ● | | | |
| user.deactivate (membership) | ● | ● | | | |
| user.manage_roles | ● | ● | | | |
| project.create | ● | ● | ● | | |
| project.view_all | ● | ● | | | |
| All project and task permissions below, on every project | ● | ● | | | |
| performance.view_own | ● | ● | ● | ● | ● |
| performance.view_team, evaluate, manage_reviews | ● | ● | | | |
| report.view, report.export (workspace-wide) | ● | ● | | | |
| audit.view | ● | ● | | | |

### Project roles

| Permission | Manager | Contributor | Viewer |
|---|:-:|:-:|:-:|
| project.view | ● | ● | ● |
| project.update | ● | | |
| project.archive | ● | | |
| project.delete | | | |
| project.manage_members | ● | | |
| project.manage_workflow | ● | | |
| task.view | ● | ● | ● |
| task.create | ● | ● | |
| task.update | ● | ● | |
| task.delete | ● | | |
| task.assign | ● | | |
| task.change_status | ● | | |
| task.update_own_status | ● | ● | |
| task.comment | ● | ● | |
| task.attach_files | ● | ● | |
| comment.moderate | ● | | |
| performance.view_team (this project) | ● | | |
| performance.evaluate (this project) | ● | | |
| report.view (this project) | ● | ● | |
| report.export (this project) | ● | | |

`project.manage_workflow` is also held by workspace Owner and Admin. A transition marked managers only requires `task.change_status`; code never checks a role name (see BUSINESS_RULES WF-6).

Added beyond the spec: `project.view_all`, `task.update_own_status`, `comment.moderate`, `audit.view`. Project deletion is reserved to Owner and Admin.

### Rights that need no permission

A user always controls their own profile, sessions, personal tasks, notifications and preferences, and can read and answer their published reviews. A workspace Viewer keeps the review response right.

### Escalation controls

- No self role changes; no granting permissions the actor lacks.
- System roles are immutable. Custom roles belong to one workspace.
- Only Owners manage Owners. Admins cannot suspend or remove an Owner.
- `is_platform_admin` is set only by a server-side command, never by an API.
- Request validators reject unknown fields, blocking mass assignment.

### Platform operator

May list users and workspaces (metadata), suspend accounts and change application settings. No access to projects, tasks, comments, reviews, files or personal tasks. Every action is audited. A database administrator can still read data; that is an operational trust boundary.

## 4. API and input

- Helmet; Content Security Policy without inline scripts; HSTS at Nginx.
- CORS allow-list from `FRONTEND_URL`, credentials only for it.
- JSON body limit 100 KB; uploads have their own route limits.
- Zod validates body, query and params, with length limits and normalisation (trim, Unicode NFC, lowercase email).
- Prisma parameterisation; no `$queryRawUnsafe`.
- Descriptions and comments are plain text or a restricted Markdown subset rendered without raw HTML.
- CSV cells starting with `=`, `+`, `-`, `@`, tab or carriage return are escaped.
- Errors return a code and request ID, never stack traces or database messages.

## 5. Files

Authorise first, then stream with a size cap. Detect type from content and compare with an allow-list; reject SVG and HTML. Random storage keys outside the web root, original name kept as metadata only. Re-encode avatars and logos to strip metadata. Download through an authorised endpoint, as attachment with `nosniff`, or by a short-lived signed URL. Optional ClamAV scan; `scan_status` blocks download of pending or infected files when scanning is enabled. Per-workspace storage quota.

## 6. Data, secrets and logging

- Database listens locally or privately; separate migrator, app and worker roles; TLS when traffic leaves the host; connection limits and statement timeouts.
- Encrypted off-server backups with restore tests. Backups contain personal data and are access-controlled.
- Environment validated at startup; production refuses short or example secrets. Secrets never committed.
- Pino redacts authorization headers, cookies, passwords and tokens. Request bodies are not logged. Emails are masked.
- Audit events: login and reuse detection, password and email changes, session revocation, invitations, role and membership changes, ownership transfer, deletions, review publication and edits, exports, platform actions.
- CI runs dependency audit and secret scanning; lockfiles committed.

Environment variables: `NODE_ENV, PORT, APP_NAME, DATABASE_URL, MIGRATION_DATABASE_URL, WORKER_DATABASE_URL, FRONTEND_URL, BACKEND_URL, JWT_ACCESS_SECRET, REFRESH_TOKEN_PEPPER, CSRF_SECRET, SMTP_*, EMAIL_FROM, STORAGE_*, LOG_LEVEL`. `COOKIE_SECRET` is omitted unless signed cookies are introduced.

## 7. Threats and required tests

| # | Threat | Severity | Control | Test | Phase |
|---|---|---|---|---|---|
| T1 | Cross-tenant read or write by changing IDs | Critical | Section 2 | Every route called with another tenant's IDs | 2 onward |
| T2 | Access to a private project in the same workspace | Critical | Policy | Non-member gets 404 | 6 |
| T3 | Privilege escalation through roles or invitations | Critical | Escalation controls | Self-promotion, over-granting | 4, 5 |
| T4 | Refresh token theft | High | Rotation, reuse detection, cookie flags | Replay revokes session | 3 |
| T5 | Parallel tabs logging users out | Medium | Single-flight, grace rule | Concurrent refresh | 3 |
| T6 | Old access token after suspension | High | Per-request check | Immediate 401 | 3 |
| T7 | CSRF on auth routes | High | Token and Origin | Missing or foreign origin | 3 |
| T8 | Account enumeration | Medium | Uniform responses | Compare responses | 3 |
| T9 | Credential stuffing | High | Rate limits | Limit reached | 3 |
| T10 | Assigning a removed member during a race | High | Row locks and triggers | Concurrent assign and remove | 8 |
| T11 | Stored XSS | High | Safe rendering, CSP | Payload corpus | 10 |
| T12 | Malicious upload or path traversal | High | Section 5 | Spoofed types, traversal names | 10 |
| T13 | Socket eavesdropping or stale rooms | High | Per-user rooms, revalidation | Removed member receives nothing | 12 |
| T14 | Performance data exposed | High | PF rules | Drafts hidden from reviewee | 11 |
| T15 | Personal tasks exposed | Critical | RLS by user | Other user, Owner, operator all fail | 9 |
| T16 | CSV injection or over-broad export | Medium | Escaping, scoping | Formula payloads | 13 |
| T17 | Secrets in logs | High | Redaction | Log capture assertion | 1, 3 |
| T18 | Expensive queries used for denial of service | Medium | Page caps, timeouts, limits | Oversize requests rejected | 13 |
| T19 | Vulnerable dependency | Medium | Audit in CI | CI gate | 1 |
| T20 | Bypassing workflow rules: forbidden transition, full status, or another project's status ID | High | Server enforcement, composite keys, row locks | Direct API calls, cross-project IDs, concurrent moves at a limit | 8 |
| T21 | Database controls missing or bypassed: privileged connection, absent policy or trigger, rewritten tenant key | Critical | Restricted role, forced RLS, immutability, startup check | DATABASE_SECURITY section 9 | 2 |

## 8. Accepted limits in v1

No multi-factor authentication (schema can add it later), in-memory rate limits, optional malware scanning, no field-level encryption. Breached-password lookup against an external service is not enabled without your approval.
