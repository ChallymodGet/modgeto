/**
 * RC-001: a new Creative signs up, verifies, completes onboarding with a
 * payment method, builds and publishes their free Service, and the public link
 * shows it.
 */
import { expect, test } from "@playwright/test";
import { emailLink, lit, phoneCode, sql, testPhone } from "./support/helpers";
import { PASSWORD } from "./support/local-env";

test("RC-001: a new Creative publishes their first Service", async ({ page }) => {
  const stamp = Date.now();
  const email = `creative-${stamp}@example.com`;
  const username = `studio${String(stamp).slice(-6)}`;
  const phone = testPhone();

  // Sign up and verify.
  await page.goto(`/auth/sign-up?next=${encodeURIComponent("/app/onboarding")}`);
  await page.getByLabel("Full name").fill("Bisi Adebayo");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Phone number").fill(phone);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/auth\/verify-email/);
  await page.goto(await emailLink(email, "Confirm"));
  await expect(page).toHaveURL(/\/auth\/verify-phone/);
  await page
    .getByRole("textbox", { name: "Verification code" })
    .pressSequentially(await phoneCode(phone));
  await page.getByRole("button", { name: "Verify phone" }).click();

  // Onboarding.
  await expect(page).toHaveURL(/\/app\/onboarding/);
  await page.getByRole("button", { name: "Get started" }).click();
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Professional title").fill("Brand designer");
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page.getByRole("heading", { name: "Your professional profile" })).toBeVisible();
  await page.getByLabel("Short introduction").fill("I design brands for food businesses.");
  await page.getByRole("checkbox", { name: "Design" }).click();
  await page.getByRole("button", { name: "Continue" }).click();

  // Business preferences: the defaults (Available, 50% commitment) are fine.
  await expect(page.getByRole("heading", { name: "Business preferences" })).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page.getByRole("heading", { name: "How Clients pay you" })).toBeVisible();
  await page.getByLabel("Name Clients see").fill("Bank transfer (Naira)");
  await page.getByLabel("Payment details").fill("Bisi Adebayo, Example Bank, 0123456789");
  await page.getByRole("button", { name: "Save method" }).click();
  await page.getByRole("button", { name: "Finish setup" }).click();
  await expect(page.getByRole("link", { name: "Go to your Dashboard" })).toBeVisible();
  // The payment details are saved to the account, not left in this browser.
  const stored = await page.evaluate(() => JSON.stringify({ ...window.localStorage }));
  expect(stored).not.toContain("0123456789");
  await page.getByRole("link", { name: "Go to your Dashboard" }).click();
  await expect(page).toHaveURL(/\/app\/creative/);

  // The free Service.
  await page.goto("/app/creative/services/new");
  const builder = page.getByRole("navigation", { name: /Service Builder/ });
  const section = (name: string) => builder.getByRole("link", { name }).click();

  await page.getByLabel("Service name").fill("Menu Design");
  await page
    .getByLabel("Short description")
    .fill("Menus that make dishes look as good as they taste.");
  await page.getByLabel("Category").click();
  await page.getByRole("option", { name: "Design" }).click();

  await section("Pricing");
  await page.getByRole("textbox", { name: "Price", exact: true }).fill("150000");
  await section("Scope");
  await page.getByRole("button", { name: "Add deliverable" }).click();
  await page
    .getByRole("textbox", { name: "Deliverable", exact: true })
    .first()
    .fill("Two-page menu design");
  await section("Delivery and Revisions");
  await page.getByRole("textbox", { name: /^Standard turnaround/ }).fill("5");
  await section("Terms");
  await page.getByRole("button", { name: "Start from a template" }).click();
  await section("Commitment and Payment");
  await page.getByRole("checkbox", { name: /Bank transfer \(Naira\)/ }).click();
  await section("Client Brief");
  await page.getByRole("button", { name: "Add section" }).click();
  await page.getByRole("button", { name: "Add question" }).click();
  await page.keyboard.insertText("What is the restaurant called?");
  await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();

  await section("Preview and Publish");
  await page.getByRole("button", { name: "Publish Service" }).click();
  await expect
    .poll(() =>
      sql(`select s.lifecycle from public.services s join public.profiles p on p.id = s.creative_id
            where p.email = ${lit(email)}`),
    )
    .toBe("PUBLISHED");

  // The public link.
  await page.goto(`/${username}`);
  await expect(page.getByRole("heading", { name: "Bisi Adebayo" })).toBeVisible();
  await page
    .getByRole("link", { name: /Menu Design/ })
    .first()
    .click();
  await expect(page).toHaveURL(new RegExp(`/${username}/menu-design`));
});
