-- Development and CI only. Never applied when NODE_ENV=production.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'wf_test') THEN
    CREATE ROLE wf_test;
  END IF;
END $$;
ALTER ROLE wf_test LOGIN INHERIT NOBYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
GRANT wf_app TO wf_test WITH INHERIT TRUE, SET FALSE;
-- Shadow and throwaway test databases.
ALTER ROLE wf_migrator CREATEDB;
