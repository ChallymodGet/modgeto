/**
 * Keeps database rules in step with the domain rules they mirror. Runs without
 * a database; the behaviour itself is covered by the pgTAP tests in
 * supabase/tests (run with `pnpm db:test`, needs local Supabase).
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CURRENCIES, RESERVED_USERNAMES } from "@/lib/domain";

const dir = join(process.cwd(), "supabase", "migrations");
const sql = readdirSync(dir)
  .filter((f) => f.endsWith(".sql"))
  .sort()
  .map((f) => readFileSync(join(dir, f), "utf8"))
  .join("\n");

describe("database mirrors the domain", () => {
  it("reserves exactly the usernames the domain reserves (D-021)", () => {
    const block = sql.slice(sql.indexOf("insert into public.reserved_usernames"));
    const values = block.slice(0, block.indexOf(";"));
    const reserved = [...values.matchAll(/\('([^']+)'\)/g)].map((m) => m[1]);
    expect(new Set(reserved)).toEqual(new Set(RESERVED_USERNAMES));
    expect(reserved).toHaveLength(RESERVED_USERNAMES.size);
  });

  it("allows exactly the domain currencies", () => {
    const m = sql.match(/create type public\.currency as enum \(([^)]*)\)/);
    expect(m).not.toBeNull();
    expect([...m![1].matchAll(/'([A-Z]+)'/g)].map((x) => x[1])).toEqual([...CURRENCIES]);
  });

  it("enables row level security on every table it creates", () => {
    const tables = [...sql.matchAll(/create table public\.(\w+)/g)].map((m) => m[1]);
    expect(tables.length).toBeGreaterThan(0);
    for (const t of tables) {
      expect(sql, `RLS missing on ${t}`).toContain(
        `alter table public.${t} enable row level security`,
      );
    }
  });
});
