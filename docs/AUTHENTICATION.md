# WorkFlow CRM: Authentication

How Phase 3 works as built. The design is in [SECURITY](SECURITY.md) section 1.

## Endpoints

All paths start with `/api/v1`. "Bearer" means an access token is required.

| Endpoint | Auth | Notes |
|---|---|---|
| `POST /auth/register` | Origin | Always `202`, whether or not the address exists |
| `POST /auth/verify-email` | Origin | Single-use link, 24 hours |
| `POST /auth/resend-verification` | Origin | Always `202` |
| `POST /auth/login` | Origin | Returns the user, access token and CSRF token; sets cookies |
| `POST /auth/refresh` | Origin, cookie, CSRF | Rotates the refresh token |
| `POST /auth/logout` | Origin, cookie, CSRF | Ends this session |
| `POST /auth/logout-all` | Origin, Bearer | Ends every session |
| `GET /auth/csrf` | cookie | Replaces a lost CSRF token |
| `POST /auth/forgot-password` | Origin | Always `202` |
| `POST /auth/reset-password` | Origin | Single-use link, 30 minutes; ends every session |
| `GET /users/me` | Bearer | Own account |
| `PATCH /users/me/password` | Bearer | Needs the current password; ends other sessions |
| `GET /users/me/sessions` | Bearer | Live sessions, paginated |
| `DELETE /users/me/sessions/:sessionId` | Bearer | `404` for anything that is not your live session |
| `GET /users/me/login-history` | Bearer | Own sign-in attempts, paginated |

## Tokens and cookies

| Item | Value |
|---|---|
| Password hash | Argon2id, 64 MiB, 3 iterations; upgraded at sign-in when settings change |
| Access token | HS256 JWT, 10 minutes, held in frontend memory |
| Refresh token | 256-bit random, stored as HMAC-SHA-256; 14 days idle, 30 days absolute |
| `__Secure-wf_refresh` | HttpOnly, Secure, SameSite=Strict, path `/api/v1/auth` |
| `__Secure-wf_csrf` | Secure, SameSite=Strict, readable; signed and bound to the session |

Every authenticated request reads the session and account, so revocation and suspension apply at once. Reusing a spent refresh token ends the session and emails the user. A repeat within 10 seconds from the same browser returns `409 REFRESH_RACE`.

## Rate limits

Held in memory, so valid for one API instance.

| Action | Per IP | Per account or user |
|---|---|---|
| Register | 10 per hour | none |
| Login | 30 per 15 min | 10 failures per 15 min |
| Forgot password, resend verification | 10 per hour | 3 per hour |
| Verify, reset | 20 per 15 min | none |
| Refresh, logout, CSRF | 120 per 15 min | none |
| Change password | 30 per 15 min | 5 per 15 min |

## Email

Messages are queued in `outbox_events` in the same transaction as the change, with the payload encrypted (`MAIL_ENCRYPTION_KEY`). The dispatcher runs inside the API process on the `wf_worker` connection, retries five times and empties the payload afterwards. Delivery is at least once.

`MAIL_TRANSPORT=file` writes messages to `backend/.mail/` for development. Production requires `smtp`.

## Database access

The identity tables have no Row-Level Security, so repository queries are narrow: by token hash, email, or a user ID taken from the verified session. Audit rows are written after setting the transaction's user context.

## Not built

- Profile update, avatar upload and the storage adapter
- Account deactivation and platform suspension endpoints
- Progressive delay on repeated attempts (fixed windows only)
- `job_runs` records for the dispatcher, and purging of expired tokens
- Multi-factor authentication
