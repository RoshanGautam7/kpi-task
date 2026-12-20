import pg from 'pg';
import { expect, inject } from 'vitest';

export async function connect(url) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  return client;
}

/**
 * The restricted connection. Aborts if the role could bypass Row-Level Security,
 * which would make every isolation test pass for the wrong reason.
 */
export async function connectRestricted() {
  const client = await connect(inject('testUrl'));
  const { rows } = await client.query(`
    SELECT current_user AS name,
      EXISTS (SELECT 1 FROM pg_roles r WHERE pg_has_role(current_user, r.oid, 'MEMBER')
                AND (r.rolsuper OR r.rolbypassrls)) AS privileged,
      EXISTS (SELECT 1 FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace
                AND pg_has_role(current_user, c.relowner, 'MEMBER')) AS owner`);
  const [role] = rows;
  if (role.name !== 'wf_test' || role.privileged || role.owner) {
    await client.end();
    throw new Error(`Tests must run as the restricted wf_test role, not ${role.name}`);
  }
  return client;
}

export const connectAdmin = () => connect(inject('adminUrl'));

export const setContext = (client, { userId = '', workspaceId = '' } = {}) =>
  client.query(
    "SELECT set_config('app.user_id', $1, true), set_config('app.workspace_id', $2, true)",
    [userId, workspaceId],
  );

/** Runs `work` in a transaction that is always rolled back. */
export async function rollback(client, context, work) {
  await client.query('BEGIN');
  try {
    if (context) await setContext(client, context);
    return await work();
  } finally {
    await client.query('ROLLBACK');
  }
}

/**
 * Runs the statements, then the deferred checks, and rolls back.
 * Resolves to the database error, or null when everything was accepted.
 */
export async function attempt(client, statements, context) {
  return rollback(client, context, async () => {
    try {
      for (const statement of [statements].flat()) {
        const [sql, values] = Array.isArray(statement) ? statement : [statement];
        await client.query(sql, values);
      }
      await client.query('SET CONSTRAINTS ALL IMMEDIATE');
      return null;
    } catch (error) {
      return error;
    }
  });
}

export async function accepts(client, statements, context) {
  const error = await attempt(client, statements, context);
  expect(error?.message ?? null).toBeNull();
}

/** `reason` matches the error message, constraint name or SQLSTATE. */
export async function rejects(client, statements, reason, context) {
  const error = await attempt(client, statements, context);
  expect(error, 'expected the database to reject this').not.toBeNull();
  const text = `${error.code} ${error.constraint ?? ''} ${error.message}`;
  expect(text).toMatch(reason);
}
