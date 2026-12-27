/**
 * Helpers for the local release journeys: database setup through the local
 * Postgres container, the local inbox (Mailpit) and phone codes the dev server
 * logs (PHONE_CODE_DELIVERY=log). Local only.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { type Page, expect } from "@playwright/test";
import { DB_CONTAINER, MAILPIT, PASSWORD, SERVER_LOG } from "./local-env";

/** Runs SQL as the local superuser; returns the first column of each row. */
export function sql(query: string): string {
  return execFileSync(
    "docker",
    ["exec", DB_CONTAINER, "psql", "-U", "postgres", "-At", "-v", "ON_ERROR_STOP=1", "-c", query],
    { encoding: "utf8" },
  ).trim();
}

/** A literal for SQL built in these tests (values are test data, never user input). */
export const lit = (value: string) => `'${value.replace(/'/g, "''")}'`;

/** Gives a seeded account a password, so it can sign in (seeds have none, D-052). */
export function prepareAccount(email: string): string {
  const id = sql(`select id from auth.users where email = ${lit(email)}`);
  if (!id) throw new Error(`No seeded account ${email}`);
  sql(`update auth.users set
         encrypted_password = extensions.crypt(${lit(PASSWORD)}, extensions.gen_salt('bf')),
         confirmation_token = coalesce(confirmation_token, ''),
         recovery_token = coalesce(recovery_token, ''),
         email_change_token_new = coalesce(email_change_token_new, ''),
         email_change = coalesce(email_change, ''),
         email_change_token_current = coalesce(email_change_token_current, ''),
         phone_change = coalesce(phone_change, ''),
         phone_change_token = coalesce(phone_change_token, ''),
         reauthentication_token = coalesce(reauthentication_token, ''),
         created_at = coalesce(created_at, now()), updated_at = coalesce(updated_at, now()),
         aud = 'authenticated', role = 'authenticated',
         instance_id = '00000000-0000-0000-0000-000000000000'
       where id = ${lit(id)}`);
  sql(`insert into auth.identities (provider_id, user_id, identity_data, provider,
         last_sign_in_at, created_at, updated_at)
       select id::text, id, jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true),
              'email', now(), now(), now()
         from auth.users where id = ${lit(id)}
       on conflict do nothing`);
  return id;
}

export async function signIn(page: Page, email: string, next?: string) {
  // The suite signs in more often than a person could (D-072 limits): start each
  // sign-in with clear counters. Local database only.
  sql("delete from public.action_rate_hits where bucket like 'auth\\_%'");
  await page.context().clearCookies();
  await page.goto(next ? `/auth/sign-in?next=${encodeURIComponent(next)}` : "/auth/sign-in");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).not.toHaveURL(/\/auth\/sign-in/);
}

export function requestId(reference: string): string {
  return sql(`select id from public.requests where reference = ${lit(reference)}`);
}

export function requestStatus(reference: string): string {
  return sql(`select status::text || coalesce('/' || awaiting_client_reason::text, '')
                from public.requests where reference = ${lit(reference)}`);
}

/** The first link in the newest email to `to` whose subject contains `subject`. */
export async function emailLink(to: string, subject: string): Promise<string> {
  for (let i = 0; i < 60; i++) {
    const list = (await (await fetch(`${MAILPIT}/messages?limit=50`)).json()) as {
      messages: { ID: string; Subject: string; To: { Address: string }[] }[];
    };
    const m = list.messages.find(
      (x) => x.To.some((r) => r.Address === to) && x.Subject.includes(subject),
    );
    if (m) {
      const full = (await (await fetch(`${MAILPIT}/message/${m.ID}`)).json()) as { HTML: string };
      const href = full.HTML.match(/href="([^"]+)"/)?.[1];
      if (href) return href.replace(/&amp;/g, "&");
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`No "${subject}" email to ${to}`);
}

/** The newest phone code the dev server logged for this number. */
export async function phoneCode(phone: string): Promise<string> {
  for (let i = 0; i < 60; i++) {
    if (existsSync(SERVER_LOG)) {
      const codes = [
        ...readFileSync(SERVER_LOG, "utf8").matchAll(/\[phone code\] \w+ to (\+\d+): (\d{6})/g),
      ]
        .filter((m) => m[1] === phone)
        .map((m) => m[2]);
      if (codes.length) return codes[codes.length - 1];
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`No phone code logged for ${phone}`);
}

/** A Nigerian test number nobody else in this run uses. */
export function testPhone(): string {
  return `+234809${String(Date.now()).slice(-7)}`;
}

/** Picks a radio choice by the text of its label (selection cards wrap real radios). */
export async function choose(page: Page, label: string | RegExp) {
  await page.getByRole("radio", { name: label }).check();
}
