-- Development and CI only. Never applied when NODE_ENV=production.
-- Shadow and throwaway test databases.
ALTER ROLE wf_migrator CREATEDB;
