/**
 * NFR-002 / RC-011 (Phase 14d-2): every core screen, for each kind of person,
 * passes axe's WCAG 2.2 A and AA rules at phone and desktop size.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { prepareAccount, requestId, requestStatus, signIn, sql } from "./support/helpers";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"];

type Finding = { path: string; rule: string; impact: string | null; nodes: string[] };

async function scan(page: Page, paths: string[]): Promise<Finding[]> {
  const found: Finding[] = [];
  for (const path of paths) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    // Entrance animations fade content in; check the settled page, not a frame mid-fade.
    // Capped, because a paused animation never finishes.
    await page.evaluate(() =>
      Promise.race([
        Promise.all(
          document
            .getAnimations()
            .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
            .map((a) => a.finished.catch(() => undefined)),
        ),
        new Promise((resolve) => setTimeout(resolve, 3000)),
      ]),
    );
    const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    for (const v of violations) {
      found.push({
        path,
        rule: `${v.id}: ${v.help}`,
        impact: v.impact ?? null,
        nodes: v.nodes.slice(0, 3).map((n) => `${n.target.join(" ")} | ${n.failureSummary ?? ""}`),
      });
    }
  }
  return found;
}

const report = (found: Finding[]) =>
  found
    .map((f) => `${f.path}\n  [${f.impact}] ${f.rule}\n    ${f.nodes.join("\n    ")}`)
    .join("\n");

test.beforeAll(() => {
  for (const email of ["ada@example.com", "kemi@example.com", "admin@example.com"]) {
    prepareAccount(email);
  }
});

test("public and sign-in screens", async ({ page }) => {
  const found = await scan(page, [
    "/",
    "/ada",
    "/ada/brand-identity",
    "/ada/brand-identity/configure",
    "/ada/brand-identity/brief",
    "/ada/brand-identity/review",
    "/auth/sign-in",
    "/auth/sign-up",
    "/auth/forgot-password",
    "/auth/account-deleted",
    "/privacy",
    "/terms",
    "/refunds",
    "/nobody-ever-here",
  ]);
  expect(found, report(found)).toEqual([]);
});

test("Client screens", async ({ page }) => {
  await signIn(page, "kemi@example.com");
  const project =
    sql(`select p.id from public.projects p join public.requests r on r.id = p.request_id
    where r.reference = 'MG-1051'`);
  const found = await scan(page, [
    "/app/client",
    "/app/client/requests",
    `/app/client/requests/${requestId("MG-1048")}`,
    `/app/client/requests/${requestId("MG-1044")}`,
    "/app/client/projects",
    `/app/client/projects/${project}`,
    "/app/client/notifications",
    "/app/client/account",
    "/app/client/account/security",
    "/app/client/account/notifications",
  ]);
  expect(found, report(found)).toEqual([]);
});

test("Creative screens", async ({ page }) => {
  await signIn(page, "ada@example.com");
  const service = sql(`select s.id from public.services s join public.creative_profiles c
    on c.user_id = s.creative_id where c.username = 'ada' and s.slug = 'brand-identity'`);
  const project =
    sql(`select p.id from public.projects p join public.requests r on r.id = p.request_id
    where r.reference = 'MG-1051'`);
  const found = await scan(page, [
    "/app/creative",
    "/app/creative/requests",
    `/app/creative/requests/${requestId("MG-1041")}`,
    `/app/creative/requests/${requestId("MG-1048")}`,
    "/app/creative/projects",
    `/app/creative/projects/${project}`,
    "/app/creative/services",
    `/app/creative/services/${service}`,
    "/app/creative/profile",
    "/app/creative/subscription",
    "/app/creative/notifications",
    "/app/creative/settings",
    "/app/creative/settings/profile",
    "/app/creative/settings/business",
    "/app/creative/settings/payment-methods",
    "/app/creative/settings/notifications",
  ]);
  expect(found, report(found)).toEqual([]);
});

test("Admin screens", async ({ page }) => {
  await signIn(page, "admin@example.com");
  const user = sql(`select id from public.profiles where email = 'ada@example.com'`);
  const found = await scan(page, [
    "/admin",
    "/admin/users",
    `/admin/users/${user}`,
    "/admin/requests",
    `/admin/requests/${requestId("MG-1048")}`,
    "/admin/projects",
    "/admin/services",
    "/admin/subscriptions",
    "/admin/moderation",
    "/admin/audit",
    "/admin/insights",
    "/admin/insights?days=7",
  ]);
  expect(found, report(found)).toEqual([]);
});

/**
 * Tabs through the first `count` stops. A stop has a visible focus indicator
 * when the area around it looks different focused and unfocused (WCAG 2.4.7).
 */
async function tabStops(page: Page, count: number) {
  const stops: { name: string; visibleFocus: boolean }[] = [];
  for (let i = 0; i < count; i++) {
    await page.keyboard.press("Tab");
    const info = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      // Past the last stop focus leaves the page; Next's dev overlay is not the product.
      if (!el || el === document.body || el.tagName === "NEXTJS-PORTAL") return null;
      // A stretched link (::after covering its card) shows focus on the whole card.
      const stretched = getComputedStyle(el, "::after").position === "absolute";
      // Selection cards draw the ring on the label that wraps the control.
      const shown = el.closest("label") ?? (stretched ? el.offsetParent : null) ?? el;
      const r = shown.getBoundingClientRect();
      const name = el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 40) ?? "";
      return {
        name: `${el.tagName.toLowerCase()} "${name}"`,
        box: { x: r.x - 6, y: r.y - 6, width: r.width + 12, height: r.height + 12 },
      };
    });
    if (!info) break;
    if (info.box.width <= 12 || info.box.height <= 12) {
      stops.push({ name: info.name, visibleFocus: false });
      continue;
    }
    const clip = {
      x: Math.max(0, info.box.x),
      y: Math.max(0, info.box.y),
      width: info.box.width,
      height: info.box.height,
    };
    await page.waitForTimeout(250); // let focus transitions finish
    const focused = await page.screenshot({ clip, animations: "disabled" });
    const handle = await page.evaluateHandle(() => document.activeElement as HTMLElement);
    await handle.evaluate((el) => el.blur());
    await page.waitForTimeout(250);
    const blurred = await page.screenshot({ clip, animations: "disabled" });
    // Focus again so the next Tab continues from here; keyboard focus keeps :focus-visible.
    await handle.evaluate((el) => el.focus());
    stops.push({ name: info.name, visibleFocus: !focused.equals(blurred) });
  }
  return stops;
}

async function checkKeyboard(page: Page, paths: string[]) {
  const problems: string[] = [];
  for (const path of paths) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const stops = await tabStops(page, 12);
    if (!stops[0]?.name.includes("Skip to content")) {
      problems.push(`${path}: first Tab reached ${stops[0]?.name}, not "Skip to content"`);
    }
    for (const stop of stops.filter((s) => !s.visibleFocus)) {
      problems.push(`${path}: no visible focus on ${stop.name}`);
    }
    // The skip link moves focus past the navigation into the main content.
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    const inMain = await page.evaluate(
      () => document.querySelector("main")?.contains(document.activeElement) ?? false,
    );
    if (!inMain) {
      problems.push(`${path}: "Skip to content" did not move focus into the main content`);
    }
  }
  return problems;
}

test("keyboard: skip link and visible focus", async ({ page }) => {
  const publicProblems = await checkKeyboard(page, [
    "/",
    "/ada",
    "/ada/brand-identity",
    "/ada/brand-identity/configure",
    "/auth/sign-in",
    "/privacy",
  ]);
  await signIn(page, "ada@example.com");
  const creativeProblems = await checkKeyboard(page, [
    "/app/creative",
    `/app/creative/requests/${requestId("MG-1041")}`,
    "/app/creative/services",
  ]);
  const problems = [...publicProblems, ...creativeProblems];
  expect(problems, problems.join("\n")).toEqual([]);
});

test("keyboard: a dialog keeps focus inside and returns it", async ({ page }) => {
  await signIn(page, "ada@example.com");
  await page.goto(`/app/creative/requests/${requestId("MG-1041")}`);
  const trigger = page
    .getByRole("button", { name: "Decline Request" })
    .filter({ visible: true })
    .first();
  await trigger.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  // Focus starts inside, and Tab cycles without escaping to the page behind.
  for (let i = 0; i < 8; i++) {
    expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);
    await page.keyboard.press("Tab");
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  // Nothing changed: the Request is still waiting for a decision.
  expect(requestStatus("MG-1041")).toBe("SUBMITTED");
});
