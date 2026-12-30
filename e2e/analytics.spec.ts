/**
 * D-079: profile and Service views are counted per day with nothing about the
 * visitor; bots and the Creative's own views aren't counted; opening a Request
 * and sharing a link are recorded once.
 */
import { expect, test } from "@playwright/test";
import { lit, prepareAccount, signIn, sql } from "./support/helpers";

const ADA = "ada@example.com";
// The test browser runs headless, which the counter treats as a bot.
const BROWSER =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
test.use({ userAgent: BROWSER });

const adaId = () => sql(`select user_id from public.creative_profiles where username = 'ada'`);
const views = (service: "profile" | string) =>
  Number(
    sql(`select coalesce(sum(v.views), 0) from public.page_view_counts v
          where v.creative_id = ${lit(adaId())} and ${
            service === "profile"
              ? "v.service_id is null"
              : `v.service_id = (select id from public.services where creative_id = v.creative_id and slug = ${lit(service)})`
          }`),
  );
const events = (name: string, user: string) =>
  Number(
    sql(`select count(*) from public.analytics_events
          where event_name = ${lit(name)} and user_id = ${lit(user)}`),
  );

test.beforeEach(() => {
  sql("delete from public.page_view_counts");
  sql("delete from public.action_rate_hits where bucket = 'page_view_ip'");
});

test("a visitor's profile and Service views are counted, a bot's aren't", async ({ page }) => {
  const counted = () => page.waitForResponse((r) => r.url().endsWith("/api/views"));
  await Promise.all([counted(), page.goto("/ada")]);
  await Promise.all([counted(), page.goto("/ada/landing-page-design")]);
  await expect.poll(() => views("profile")).toBe(1);
  await expect.poll(() => views("landing-page-design")).toBe(1);

  const id = adaId();
  const bot = await page.request.post("/api/views", {
    headers: { "user-agent": "Googlebot/2.1 (+http://www.google.com/bot.html)" },
    data: { kind: "profile", id },
  });
  expect(bot.status()).toBe(204);
  const nonsense = await page.request.post("/api/views", { data: { kind: "request", id } });
  expect(nonsense.status()).toBe(204);
  expect(views("profile")).toBe(1);
});

test("the Creative's own views aren't counted; a Request opened and a link shared are recorded once", async ({
  page,
  context,
}) => {
  const id = prepareAccount(ADA);
  sql(`delete from public.analytics_events
        where user_id = ${lit(id)} and event_name in ('creative_reviewed', 'first_link_shared')`);
  await signIn(page, ADA);

  await Promise.all([
    page.waitForResponse((r) => r.url().endsWith("/api/views")),
    page.goto("/ada"),
  ]);
  expect(views("profile")).toBe(0);

  const request = sql(`select id from public.requests where creative_id = ${lit(id)} limit 1`);
  await page.goto(`/app/creative/requests/${request}`);
  await expect.poll(() => events("creative_reviewed", id)).toBe(1);
  await page.reload();
  await page.waitForLoadState("networkidle");
  expect(events("creative_reviewed", id)).toBe(1);

  // The test browser's clipboard isn't dependable at phone size: a stand-in.
  await context.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async () => {} },
      configurable: true,
    });
  });
  await page.goto("/app/creative/profile");
  // Clicks before the page has hydrated do nothing, so click until it copies.
  await expect(async () => {
    await page
      .getByRole("button", { name: /Copy My Link|Copied/ })
      .first()
      .click();
    await expect(page.getByRole("button", { name: "Copied" }).first()).toBeVisible({
      timeout: 2_000,
    });
  }).toPass();
  await expect.poll(() => events("first_link_shared", id)).toBe(1);
});
