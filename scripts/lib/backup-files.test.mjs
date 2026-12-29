import { describe, expect, it } from "vitest";
import { comparableCounts, countCopyRows, differences, platformTriggers } from "./backup-files.mjs";

describe("countCopyRows", () => {
  it("counts the rows of every COPY block, empty ones included", () => {
    const sql = [
      "SET client_encoding = 'UTF8';",
      'COPY "auth"."users" ("id", "email") FROM stdin;',
      "1\ta@example.com",
      "2\tb@example.com",
      "\\.",
      "",
      'COPY "public"."profiles" ("id") FROM stdin;',
      "\\.",
      'COPY "public"."services" ("id", "name") FROM stdin;',
      "s1\tMenu Design",
      "\\.",
    ].join("\n");
    expect(countCopyRows(sql)).toEqual({
      "auth.users": 2,
      "public.profiles": 0,
      "public.services": 1,
    });
  });

  it("reads Windows line endings", () => {
    expect(countCopyRows('COPY "public"."a" ("id") FROM stdin;\r\n1\r\n\\.\r\n')).toEqual({
      "public.a": 1,
    });
  });
});

describe("platformTriggers", () => {
  it("keeps only triggers that call our public functions", () => {
    const sql = [
      'CREATE OR REPLACE TRIGGER "on_auth_user_saved" AFTER INSERT ON "auth"."users" FOR EACH ROW EXECUTE FUNCTION "public"."sync_profile_from_auth"();',
      'CREATE OR REPLACE TRIGGER "update_objects_updated_at" BEFORE UPDATE ON "storage"."objects" FOR EACH ROW EXECUTE FUNCTION "storage"."update_updated_at_column"();',
      'CREATE OR REPLACE TRIGGER "split"',
      '  AFTER DELETE ON "auth"."users"',
      '  FOR EACH ROW EXECUTE FUNCTION "public"."on_delete"();',
    ].join("\n");
    expect(platformTriggers(sql)).toEqual([
      'CREATE OR REPLACE TRIGGER "on_auth_user_saved" AFTER INSERT ON "auth"."users" FOR EACH ROW EXECUTE FUNCTION "public"."sync_profile_from_auth"();',
      'CREATE OR REPLACE TRIGGER "split"\n  AFTER DELETE ON "auth"."users"\n  FOR EACH ROW EXECUTE FUNCTION "public"."on_delete"();',
    ]);
  });
});

describe("comparableCounts and differences", () => {
  it("compares public and auth tables and lists what differs", () => {
    const expected = comparableCounts({
      "public.a": 2,
      "auth.users": 1,
      "storage.buckets": 0,
      "supabase_migrations.schema_migrations": 3,
    });
    expect(expected).toEqual({
      "public.a": 2,
      "auth.users": 1,
      "supabase_migrations.schema_migrations": 3,
    });
    expect(
      differences(expected, {
        "public.a": 1,
        "auth.users": 1,
        "public.b": 0,
        "supabase_migrations.schema_migrations": 3,
      }),
    ).toEqual(["public.a: expected 2, got 1", "public.b: expected nothing, got 0"]);
  });
});
