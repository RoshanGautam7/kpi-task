-- Cluster roles. Run as a superuser through scripts/db-setup.js; safe to rerun.
-- Passwords are set by the script and never stored here.
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('wf_migrator', 'LOGIN BYPASSRLS'),
    ('wf_app',      'LOGIN NOBYPASSRLS'),
    -- Unused, but an applied migration checks that it exists.
    ('wf_worker',   'NOLOGIN NOBYPASSRLS')
  ) AS v(name, attributes)
  LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r.name) THEN
      EXECUTE format('CREATE ROLE %I', r.name);
    END IF;
    EXECUTE format('ALTER ROLE %I %s NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION',
                   r.name, r.attributes);
  END LOOP;
END $$;
