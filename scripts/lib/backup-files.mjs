/**
 * Pure helpers for database backups (D-076), shared by `pnpm db:backup` and
 * `pnpm db:restore-check`, and unit-tested. No I/O here.
 */

/** Rows per table in a `supabase db dump --data-only --use-copy` file. */
export function countCopyRows(dataSql) {
  const counts = {};
  let table = null;
  for (const line of dataSql.split(/\r?\n/)) {
    if (table === null) {
      const m = /^COPY "([^"]+)"\."([^"]+)" .* FROM stdin;$/.exec(line);
      if (m) {
        table = `${m[1]}.${m[2]}`;
        counts[table] = 0;
      }
    } else if (line === "\\.") {
      table = null;
    } else {
      counts[table] += 1;
    }
  }
  return counts;
}

/**
 * Our own triggers on Supabase-managed tables (auth, storage), which the
 * schema dump leaves out: the `CREATE OR REPLACE TRIGGER` statements in a dump
 * of those schemas that call a function in `public`. Without them a restored
 * project would, for example, stop creating profiles on sign-up.
 */
export function platformTriggers(platformSchemaSql) {
  const statements = [];
  let current = null;
  for (const line of platformSchemaSql.split(/\r?\n/)) {
    if (current === null && line.startsWith("CREATE OR REPLACE TRIGGER ")) current = [];
    if (current === null) continue;
    current.push(line);
    if (line.trimEnd().endsWith(";")) {
      const statement = current.join("\n");
      if (/EXECUTE FUNCTION "public"\./.test(statement)) statements.push(statement);
      current = null;
    }
  }
  return statements;
}

/**
 * Tables whose row counts are compared after a restore: ours, accounts and
 * migration history (Supabase's other bookkeeping excluded).
 */
const COMPARED_SCHEMAS = ["public.", "auth.", "supabase_migrations."];

export function comparableCounts(counts) {
  return Object.fromEntries(
    Object.entries(counts).filter(([t]) => COMPARED_SCHEMAS.some((s) => t.startsWith(s))),
  );
}

/** The differences between two { name: value } maps, as readable lines. */
export function differences(expected, actual) {
  const keys = [...new Set([...Object.keys(expected), ...Object.keys(actual)])].sort();
  return keys
    .filter((k) => expected[k] !== actual[k])
    .map((k) => `${k}: expected ${expected[k] ?? "nothing"}, got ${actual[k] ?? "nothing"}`);
}
