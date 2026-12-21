-- Least-privilege grants and integrity constraints for the authentication schema.
-- Tables are owned by wf_migrator; the application connects as the restricted role
-- wf_app. There is no Row-Level Security: a single shared team, with authorization
-- enforced in the service layer. See docs/DATABASE_SECURITY.md.

DO $$
BEGIN
  IF (SELECT count(*) FROM pg_roles WHERE rolname IN ('wf_migrator', 'wf_app', 'wf_worker')) <> 3 THEN
    RAISE EXCEPTION 'Database roles are missing. Run the role bootstrap first (npm run db:setup).';
  END IF;
  EXECUTE format('REVOKE ALL ON DATABASE %I FROM PUBLIC', current_database());
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO wf_app, wf_worker', current_database());
END $$;

REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO wf_app, wf_worker;

-- The application role reads and writes the mutable tables, but owns nothing and
-- cannot alter their shape. Prisma's _prisma_migrations table is never granted.
GRANT SELECT, INSERT, UPDATE, DELETE ON
  users,
  user_sessions,
  refresh_tokens,
  email_verification_tokens,
  password_reset_tokens
  TO wf_app;

-- Append-only security logs: insert and read only, never update or delete.
GRANT SELECT, INSERT ON login_events, audit_logs TO wf_app;

-- Integrity constraints
ALTER TABLE users ADD CONSTRAINT ck_email_lower CHECK (email = lower(email));
ALTER TABLE users ADD CONSTRAINT ck_full_name CHECK (char_length(btrim(full_name)) BETWEEN 1 AND 200);
ALTER TABLE users ADD CONSTRAINT ck_deactivated CHECK ((status = 'DEACTIVATED') = (deactivated_at IS NOT NULL));
ALTER TABLE login_events ADD CONSTRAINT ck_login_outcome
  CHECK (outcome IN ('SUCCESS', 'BAD_CREDENTIALS', 'DEACTIVATED', 'RATE_LIMITED'));
