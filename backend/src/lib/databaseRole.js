export class UnsafeDatabaseRoleError extends Error {
  constructor(reasons) {
    super(`Unsafe database role: ${reasons.join(', ')}. The API must connect as wf_app.`);
    this.name = 'UnsafeDatabaseRoleError';
  }
}

/** Row-Level Security only protects a role that cannot bypass it. */
export async function assertRestrictedRole(client) {
  const [row] = await client.$queryRaw`
    SELECT
      EXISTS (SELECT 1 FROM pg_roles r
               WHERE pg_has_role(current_user, r.oid, 'MEMBER')
                 AND (r.rolsuper OR r.rolbypassrls)) AS privileged,
      EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
               WHERE n.nspname = 'public'
                 AND pg_has_role(current_user, c.relowner, 'MEMBER')) AS owner`;
  const reasons = [
    row.privileged && 'it is or belongs to a superuser or BYPASSRLS role',
    row.owner && 'it owns database objects',
  ].filter(Boolean);
  if (reasons.length > 0) throw new UnsafeDatabaseRoleError(reasons);
}
