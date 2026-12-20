-- Cluster roles. Run as a superuser through scripts/db-setup.js; safe to rerun.
-- Passwords are set by the script and never stored here. See docs/DATABASE_SECURITY.md section 1.
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('wf_migrator', 'LOGIN BYPASSRLS'),
    ('wf_app',      'LOGIN NOBYPASSRLS'),
    ('wf_worker',   'LOGIN BYPASSRLS'),
    ('wf_definer',  'NOLOGIN BYPASSRLS')
  ) AS v(name, attributes)
  LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r.name) THEN
      EXECUTE format('CREATE ROLE %I', r.name);
    END IF;
    EXECUTE format('ALTER ROLE %I %s NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION',
                   r.name, r.attributes);
  END LOOP;
END $$;

-- Lets migrations hand functions to wf_definer without inheriting its rights.
GRANT wf_definer TO wf_migrator WITH INHERIT FALSE, SET TRUE;
