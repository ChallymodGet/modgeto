/**
 * Queries run by `pnpm db:backup` and `pnpm db:restore-check` (D-076).
 */

/**
 * Writes the exact permissions of everything in `public`, and the default
 * permissions for new objects, as SQL statements. Supabase's schema dump only
 * adds grants, and a new project gives anon and authenticated full rights on
 * every table it creates (TRUNCATE included, which ignores row level
 * security), so without this a restore would undo the hardening (D-072).
 * Each object first loses every right, then gets back exactly what it had,
 * column grants included.
 */
export const PRIVILEGES_SQL = String.raw`
with objs as (
  select format('%s %I.%I', case when c.relkind = 'S' then 'SEQUENCE' else 'TABLE' end, n.nspname, c.relname) as obj,
         coalesce(c.relacl, acldefault(case when c.relkind = 'S' then 's' else 'r' end::"char", c.relowner)) as acl,
         c.relowner as owner
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'S', 'f')
  union all
  select format('ROUTINE %I.%I(%s)', n.nspname, p.proname, pg_get_function_identity_arguments(p.oid)),
         coalesce(p.proacl, acldefault('f', p.proowner)), p.proowner
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   left join pg_depend d on d.objid = p.oid and d.deptype = 'e'
   where n.nspname = 'public' and p.prokind in ('f', 'p') and d.objid is null
),
defaults as (
  select pg_get_userbyid(d.defaclrole) as role,
         case d.defaclobjtype when 'r' then 'TABLES' when 'S' then 'SEQUENCES' when 'f' then 'FUNCTIONS' end as kind,
         d.defaclacl as acl, d.defaclrole as owner
    from pg_default_acl d
   where d.defaclnamespace = 'public'::regnamespace and d.defaclobjtype in ('r', 'S', 'f')
     and pg_get_userbyid(d.defaclrole) = 'postgres'
)
select stmt from (
  select obj as k, 0 as step, format('REVOKE ALL ON %s FROM PUBLIC, anon, authenticated, service_role;', obj) as stmt
    from objs
  union all
  select obj, 1, format('GRANT %s ON %s TO %s%s;', a.privilege_type, obj,
         case when a.grantee = 0 then 'PUBLIC' else quote_ident(pg_get_userbyid(a.grantee)) end,
         case when a.is_grantable then ' WITH GRANT OPTION' else '' end)
    from objs, aclexplode(acl) a
   where a.grantee <> owner
  union all
  -- Column grants (REVOKE ALL on a table removes them too).
  select format('TABLE %I.%I', n.nspname, c.relname), 2,
         format('GRANT %s (%I) ON TABLE %I.%I TO %s%s;', g.privilege_type, a.attname, n.nspname, c.relname,
         case when g.grantee = 0 then 'PUBLIC' else quote_ident(pg_get_userbyid(g.grantee)) end,
         case when g.is_grantable then ' WITH GRANT OPTION' else '' end)
    from pg_attribute a
    join pg_class c on c.oid = a.attrelid
    join pg_namespace n on n.oid = c.relnamespace,
         aclexplode(a.attacl) g
   where n.nspname = 'public' and a.attacl is not null and not a.attisdropped and g.grantee <> c.relowner
  union all
  select 'zz ' || kind, 0, format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public REVOKE ALL ON %s FROM PUBLIC, anon, authenticated, service_role;', role, kind)
    from defaults
  union all
  select 'zz ' || kind, 1, format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public GRANT %s ON %s TO %s;', role, a.privilege_type, kind,
         case when a.grantee = 0 then 'PUBLIC' else quote_ident(pg_get_userbyid(a.grantee)) end)
    from defaults, aclexplode(acl) a
   where a.grantee <> owner
) s
order by k, step, stmt;
`;

/**
 * One line per security-relevant fact about the app's database: permissions
 * (tables, sequences, columns, functions, defaults), row level security,
 * policies, function bodies and triggers. Compared before and after a
 * restore; function bodies and policy expressions are hashed.
 */
/** An ACL as sorted "grantee:privilege" entries, so the same rights in another order compare equal. */
/** An empty ACL means the built-in default for the object's kind and owner, so it is expanded first. */
const acl = (expr, kind, owner) => {
  const value = kind ? `coalesce(${expr}, acldefault(${kind}, ${owner}))` : expr;
  return String.raw`coalesce((select string_agg(e, ',' order by e) from (
    select case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end
           || ':' || a.privilege_type || case when a.is_grantable then '*' else '' end as e
      from aclexplode(${value}) a) entries), 'none')`;
};

export const FINGERPRINT_SQL = String.raw`
select line from (
  select format('schema-acl public %s', ${acl("n.nspacl", `'n'::"char"`, "n.nspowner")}) as line
    from pg_namespace n where n.nspname = 'public'
  union all
  select format('type-acl %s %s', t.oid::regtype, ${acl("t.typacl", `'T'::"char"`, "t.typowner")})
    from pg_type t where t.typnamespace = 'public'::regnamespace and t.typacl is not null
  union all
  select format('acl %s %s', c.oid::regclass, ${acl("c.relacl", `(case when c.relkind = 'S' then 's' else 'r' end)::"char"`, "c.relowner")}) as line
    from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm', 'S', 'f')
  union all
  select format('column-acl %s.%I %s', a.attrelid::regclass, a.attname, ${acl("a.attacl")})
    from pg_attribute a join pg_class c on c.oid = a.attrelid
   where c.relnamespace = 'public'::regnamespace and a.attacl is not null and not a.attisdropped
  union all
  select format('rls %s %s %s', c.oid::regclass, c.relrowsecurity, c.relforcerowsecurity)
    from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
  union all
  select format('policy %s.%I %s %s %s %s', schemaname, tablename, policyname, cmd, roles::text,
                md5(coalesce(qual, '') || '|' || coalesce(with_check, '')))
    from pg_policies where schemaname = 'public'
  union all
  select format('function %s %s %s %s', p.oid::regprocedure, ${acl("p.proacl", `'f'::"char"`, "p.proowner")}, p.prosecdef,
                md5(p.prosrc || coalesce(array_to_string(p.proconfig, ','), '')))
    from pg_proc p left join pg_depend d on d.objid = p.oid and d.deptype = 'e'
   where p.pronamespace = 'public'::regnamespace and d.objid is null
  union all
  select format('default-acl %s %s %s', pg_get_userbyid(defaclrole), defaclobjtype, ${acl("defaclacl")})
    from pg_default_acl where defaclnamespace = 'public'::regnamespace and pg_get_userbyid(defaclrole) = 'postgres'
  union all
  select format('trigger %s %s %s', t.tgrelid::regclass, t.tgname, md5(pg_get_triggerdef(t.oid)))
    from pg_trigger t join pg_class c on c.oid = t.tgrelid
   where not t.tgisinternal and c.relnamespace in ('public'::regnamespace, 'auth'::regnamespace)
) f
order by line;
`;

/** Row counts for every table in public, auth and supabase_migrations, as "schema.table count" lines. */
export const ROW_COUNTS_SQL = String.raw`
select format('%s.%s %s', table_schema, table_name,
       (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', table_schema, table_name), false, true, '')))[1]::text)
  from information_schema.tables
 where table_schema in ('public', 'auth', 'supabase_migrations') and table_type = 'BASE TABLE'
   and (table_schema, table_name) not in (('auth', 'schema_migrations'))
 order by 1;
`;
