/**
 * Keeps database rules in step with the domain rules they mirror. Runs without
 * a database; the behaviour itself is covered by the pgTAP tests in
 * supabase/tests (run with `pnpm db:test`, needs local Supabase).
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ALLOWED_MIME_TYPES,
  CURRENCIES,
  capacityPrice,
  MAX_FILE_BYTES,
  type Market,
  PRICING_MODES,
  QUESTION_TYPES,
  REQUEST_STATUSES,
  RESERVED_USERNAMES,
} from "@/lib/domain";
import {
  OTP_EXPIRY_MINUTES,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_SECONDS,
  GUEST_STARTS_PER_NETWORK_HOUR,
  PHONE_SEND_LIMITS,
} from "@/features/auth/policy";
import { categories } from "@/lib/fixtures";
import { fixtureUuid } from "./seed-from-fixtures";

const dir = join(process.cwd(), "supabase", "migrations");
const sql = readdirSync(dir)
  .filter((f) => f.endsWith(".sql"))
  .sort()
  .map((f) => readFileSync(join(dir, f), "utf8"))
  .join("\n");

describe("database mirrors the domain", () => {
  it("adds the same launch categories as the fixtures (D-073)", () => {
    const block = sql.slice(sql.indexOf("insert into public.service_categories (id, name"));
    const rows = [
      ...block.slice(0, block.indexOf(";")).matchAll(/\('([^']+)', '([^']+)', (\d+), true\)/g),
    ];
    expect(rows.map((m) => [m[1], m[2], Number(m[3])])).toEqual(
      categories.map((c) => [fixtureUuid(c.id), c.name, c.displayOrder]),
    );
  });

  it("reserves exactly the usernames the domain reserves (D-021)", () => {
    const block = sql.slice(sql.indexOf("insert into public.reserved_usernames"));
    const values = block.slice(0, block.indexOf(";"));
    const reserved = [...values.matchAll(/\('([^']+)'\)/g)].map((m) => m[1]);
    expect(new Set(reserved)).toEqual(new Set(RESERVED_USERNAMES));
    expect(reserved).toHaveLength(RESERVED_USERNAMES.size);
  });

  const enumValues = (name: string) => {
    const m = sql.match(new RegExp(String.raw`create type public\.${name} as enum \(([^)]*)\)`));
    expect(m, `enum ${name} missing`).not.toBeNull();
    return [...m![1].matchAll(/'([A-Z_]+)'/g)].map((x) => x[1]);
  };

  it("allows exactly the domain currencies", () => {
    expect(enumValues("currency")).toEqual([...CURRENCIES]);
  });

  it("allows exactly the domain pricing modes and Brief question types", () => {
    expect(enumValues("pricing_mode")).toEqual([...PRICING_MODES]);
    expect(enumValues("brief_question_type")).toEqual([...QUESTION_TYPES]);
  });

  it("allows exactly the domain Request statuses", () => {
    expect(enumValues("request_status")).toEqual([...REQUEST_STATUSES]);
  });

  it("stores exactly the approved D-001 capacity prices", () => {
    const block = sql.slice(sql.indexOf("insert into public.capacity_prices"));
    const rows = [...block.slice(0, block.indexOf(";")).matchAll(/\((\d+), '(NG|INTL)', (\d+)\)/g)];
    expect(rows).toHaveLength(20);
    for (const [, limit, market, amount] of rows) {
      expect(BigInt(amount), `${market} ${limit}`).toBe(
        capacityPrice(Number(limit), market as Market).amountMinor,
      );
    }
  });

  it("accepts exactly the domain file types and size limit (D-018)", () => {
    const m = sql.match(/check \(mime_type in \(([\s\S]*?)\)\)/);
    expect(m, "file type allowlist missing").not.toBeNull();
    const types = [...m![1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
    expect(new Set(types)).toEqual(new Set([...ALLOWED_MIME_TYPES, "image/svg+xml"]));
    expect(types).toHaveLength(ALLOWED_MIME_TYPES.size + 1);
    expect(sql).toContain(`check (size_bytes between 1 and ${MAX_FILE_BYTES})`);
  });

  it("keeps Paystack out of Client Project payment records (CLAUDE.md §4)", () => {
    const blocks = [...sql.matchAll(/create table public\.(project_\w+) \(([\s\S]*?)\r?\n\);/g)];
    expect(blocks.map((b) => b[1])).toContain("project_payment_confirmations");
    for (const [, name, body] of blocks) {
      expect(body.toLowerCase(), `${name} mentions Paystack`).not.toContain("paystack");
    }
  });

  it("applies the approved phone code rules and send limits (D-041, D-053)", () => {
    const constant = (name: string) => {
      const m = sql.match(new RegExp(String.raw`${name} constant int := (\d+);`));
      expect(m, `${name} missing`).not.toBeNull();
      return Number(m![1]);
    };
    expect(constant("code_expiry_minutes")).toBe(OTP_EXPIRY_MINUTES);
    expect(constant("max_attempts")).toBe(OTP_MAX_ATTEMPTS);
    expect(constant("resend_cooldown_seconds")).toBe(OTP_RESEND_COOLDOWN_SECONDS);
    expect(constant("per_phone_hour")).toBe(PHONE_SEND_LIMITS.perPhoneHour);
    expect(constant("per_phone_day")).toBe(PHONE_SEND_LIMITS.perPhoneDay);
    expect(constant("per_account_day")).toBe(PHONE_SEND_LIMITS.perAccountDay);
    expect(constant("per_ip_hour")).toBe(PHONE_SEND_LIMITS.perIpHour);
  });

  it("limits Guest sessions per network as approved (D-054)", () => {
    const m = sql.match(/guest_starts_per_ip_hour constant int := (\d+);/);
    expect(m).not.toBeNull();
    expect(Number(m![1])).toBe(GUEST_STARTS_PER_NETWORK_HOUR);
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
