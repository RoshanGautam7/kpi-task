// Reads the live PostgreSQL catalogue and reports every difference from expected.js,
// in both directions. Does not use Prisma.
import * as expected from './expected.js';

const PUBLIC = "'public'::regnamespace";

export async function catalogueProblems(db) {
  const problems = [];
  const rows = async (sql, values) => (await db.query(sql, values)).rows;
  const compare = (what, actual, wanted) => {
    for (const item of wanted)
      if (!actual.includes(item)) problems.push(`${what} missing: ${item}`);
    for (const item of actual)
      if (!wanted.includes(item)) problems.push(`${what} unexpected: ${item}`);
  };
  const list = async (sql) => (await rows(sql)).map((r) => r.item);

  // C1 roles
  const roles = await rows(`SELECT rolname, rolcanlogin, rolsuper, rolbypassrls, rolcreaterole,
    rolreplication FROM pg_roles WHERE rolname LIKE 'wf\\_%' ORDER BY 1`);
  compare(
    'role',
    roles.map((r) => Object.values(r).join(' ')),
    Object.entries(expected.ROLE_ATTRIBUTES).map(([name, a]) => [name, ...a].join(' ')),
  );
  compare(
    'membership',
    await list(`SELECT m.rolname || ' in ' || g.rolname AS item FROM pg_auth_members a
      JOIN pg_roles m ON m.oid = a.member JOIN pg_roles g ON g.oid = a.roleid
      WHERE m.rolname LIKE 'wf\\_%' OR g.rolname LIKE 'wf\\_%'`),
    expected.MEMBERSHIPS,
  );

  // C2 tables and Row-Level Security
  const tables = await rows(`SELECT relname, relrowsecurity, relforcerowsecurity,
      pg_get_userbyid(relowner) AS owner
    FROM pg_class WHERE relnamespace = ${PUBLIC} AND relkind IN ('r','p','v','m','f')
      AND relname <> '_prisma_migrations'`);
  compare(
    'table',
    tables.map((t) => t.relname),
    expected.ALL_TABLES,
  );
  for (const t of tables) {
    const wanted = expected.RLS_TABLES.includes(t.relname);
    if (t.relrowsecurity !== wanted) problems.push(`RLS enabled wrong on ${t.relname}`);
    if (t.relforcerowsecurity !== wanted) problems.push(`RLS forced wrong on ${t.relname}`);
    if (t.owner !== 'wf_migrator') problems.push(`${t.relname} owned by ${t.owner}`);
  }

  // C3 policies: all permissive and for wf_app only
  compare(
    'policy',
    await list(`SELECT tablename || '.' || policyname || ':' || cmd AS item FROM pg_policies
      WHERE schemaname = 'public' AND roles = '{wf_app}' AND permissive = 'PERMISSIVE'`),
    Object.entries(expected.POLICIES).flatMap(([t, p]) => p.map((name) => `${t}.${name}`)),
  );
  const [{ count }] = await rows("SELECT count(*) FROM pg_policies WHERE schemaname = 'public'");
  const wantedPolicies = Object.values(expected.POLICIES).flat().length;
  if (Number(count) !== wantedPolicies)
    problems.push(`policy count ${count}, not ${wantedPolicies}`);

  // C4 privileges, from the access control lists so that nothing is missed
  const acl = await rows(`
    SELECT coalesce(r.rolname, 'PUBLIC') AS role, c.relname, x.privilege_type AS privilege
      FROM pg_class c CROSS JOIN LATERAL aclexplode(c.relacl) x
      LEFT JOIN pg_roles r ON r.oid = x.grantee
     WHERE c.relnamespace = ${PUBLIC} AND x.grantee <> c.relowner`);
  const names = { S: 'SELECT', I: 'INSERT', U: 'UPDATE', D: 'DELETE' };
  const wantedGrants = [];
  const add = (role, table, letters) => {
    for (const letter of letters) wantedGrants.push(`${role} ${table} ${names[letter]}`);
  };
  for (const [table, [app, worker]] of Object.entries(expected.GRANTS)) {
    add('wf_app', table, app);
    add('wf_worker', table, worker);
  }
  for (const [table, letters] of Object.entries(expected.DEFINER_GRANTS)) {
    add('wf_definer', table, letters);
  }
  compare(
    'grant',
    acl.map((g) => `${g.role} ${g.relname} ${g.privilege}`),
    wantedGrants,
  );
  compare(
    'column grant',
    await list(`SELECT coalesce(r.rolname, 'PUBLIC') || ' ' || c.relname || '.' || a.attname || ' '
        || x.privilege_type AS item
      FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid
      CROSS JOIN LATERAL aclexplode(a.attacl) x LEFT JOIN pg_roles r ON r.oid = x.grantee
     WHERE c.relnamespace = ${PUBLIC}`),
    expected.COLUMN_GRANTS,
  );
  compare(
    'schema privilege',
    await list(`SELECT coalesce(r.rolname, 'PUBLIC') || ' ' || x.privilege_type AS item
      FROM pg_namespace n CROSS JOIN LATERAL aclexplode(n.nspacl) x
      LEFT JOIN pg_roles r ON r.oid = x.grantee
     WHERE n.nspname = 'public' AND x.grantee <> n.nspowner`),
    ['wf_app USAGE', 'wf_definer USAGE', 'wf_worker USAGE'],
  );

  // C5 triggers, all enabled
  const triggers = await rows(`SELECT c.relname || '.' || t.tgname AS item, t.tgenabled
    FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
    WHERE NOT t.tgisinternal AND c.relnamespace = ${PUBLIC}`);
  compare('trigger', triggers.map((t) => t.item).sort(), expected.TRIGGERS);
  for (const t of triggers) if (t.tgenabled !== 'O') problems.push(`trigger disabled: ${t.item}`);
  // Foreign key triggers must not be disabled either.
  const [internal] =
    await rows(`SELECT count(*) FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
    WHERE c.relnamespace = ${PUBLIC} AND t.tgenabled <> 'O'`);
  if (Number(internal.count) > 0) problems.push('a trigger is not enabled');

  // C6 functions (extension functions excluded)
  const functions =
    await rows(`SELECT p.oid, p.proname, p.prosecdef, pg_get_userbyid(p.proowner) AS owner,
      coalesce(array_to_string(p.proconfig, ','), '') AS config
    FROM pg_proc p WHERE p.pronamespace = ${PUBLIC}
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')`);
  compare(
    'definer function',
    functions.filter((f) => f.prosecdef).map((f) => f.proname),
    expected.DEFINER_FUNCTIONS,
  );
  compare(
    'invoker function',
    functions.filter((f) => !f.prosecdef).map((f) => f.proname),
    expected.INVOKER_FUNCTIONS,
  );
  for (const f of functions) {
    const owner = f.prosecdef ? 'wf_definer' : 'wf_migrator';
    if (f.owner !== owner) problems.push(`${f.proname} owned by ${f.owner}`);
    if (!f.config.includes('search_path=')) problems.push(`${f.proname} has no fixed search_path`);
  }
  compare(
    'function grant',
    await list(`SELECT coalesce(r.rolname, 'PUBLIC') || ' ' || p.proname AS item
      FROM pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) x
      LEFT JOIN pg_roles r ON r.oid = x.grantee
     WHERE p.pronamespace = ${PUBLIC} AND x.grantee <> p.proowner
       AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')`),
    expected.FUNCTION_GRANTS,
  );

  // C7 constraints
  compare(
    'check constraint',
    await list(`SELECT conname AS item FROM pg_constraint
      WHERE connamespace = ${PUBLIC} AND contype = 'c' AND convalidated`),
    [...Object.keys(expected.CHECKS), ...expected.OTHER_CHECKS],
  );
  for (const row of await rows(`SELECT conname FROM pg_constraint WHERE connamespace = ${PUBLIC}
      AND contype = 'f' AND (confupdtype <> 'a' OR NOT convalidated)`)) {
    problems.push(`foreign key cascades updates or is unvalidated: ${row.conname}`);
  }

  // C8 indexes
  for (const row of await rows(`SELECT indexrelid::regclass::text AS name FROM pg_index i
      JOIN pg_class c ON c.oid = i.indrelid WHERE c.relnamespace = ${PUBLIC} AND NOT indisvalid`)) {
    problems.push(`invalid index: ${row.name}`);
  }
  return problems;
}

/** Full definitions, compared with a reviewed snapshot committed to the repository. */
export async function catalogueDefinitions(db) {
  const sections = {
    policies: `SELECT format('%s.%s %s USING %s CHECK %s', tablename, policyname, cmd, qual, with_check) AS d
      FROM pg_policies WHERE schemaname = 'public'`,
    triggers: `SELECT pg_get_triggerdef(t.oid) AS d FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
      WHERE NOT t.tgisinternal AND c.relnamespace = ${PUBLIC}`,
    constraints: `SELECT format('%s %s %s', conrelid::regclass, conname, pg_get_constraintdef(oid)) AS d
      FROM pg_constraint WHERE connamespace = ${PUBLIC}`,
    indexes: `SELECT indexdef AS d FROM pg_indexes WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`,
    functions: `SELECT replace(pg_get_functiondef(p.oid), chr(13), '') AS d FROM pg_proc p
      WHERE p.pronamespace = ${PUBLIC}
        AND NOT EXISTS (SELECT 1 FROM pg_depend x WHERE x.objid = p.oid AND x.deptype = 'e')`,
  };
  let text = '';
  for (const [name, sql] of Object.entries(sections)) {
    const { rows } = await db.query(sql);
    text += `## ${name}\n${rows
      .map((r) => r.d.trim())
      .sort()
      .join('\n')}\n\n`;
  }
  return text;
}
