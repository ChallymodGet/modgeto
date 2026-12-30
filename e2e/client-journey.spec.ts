/**
 * RC-002: a Guest configures a Service and completes the Brief, then signs up,
 * confirms their email and phone, comes back to their saved progress and
 * submits the Request.
 */
import { expect, test } from "@playwright/test";
import { emailLink, lit, phoneCode, requestStatus, sql, testPhone } from "./support/helpers";
import { PASSWORD } from "./support/local-env";

test("RC-002: a Guest's progress survives sign-up and verification", async ({ page }) => {
  const email = `client-${Date.now()}@example.com`;
  const phone = testPhone();
  const started = sql("select now()");

  // Configure as a Guest.
  await page.goto("/ada/brand-identity/configure");
  await page.getByRole("radio", { name: /Standard/ }).check();
  await page.getByRole("button", { name: "Continue" }).last().click();
  await page.getByRole("radio", { name: "Digital first" }).check();
  // Then the remaining steps as they come.
  for (let step = 0; step < 6 && !/\/brief/.test(page.url()); step++) {
    const before = page.url();
    await page.getByRole("button", { name: "Continue" }).last().click();
    await expect.poll(() => page.url()).not.toBe(before);
  }
  await expect(page).toHaveURL(/\/brief/);

  // The Brief, section by section.
  await page.getByLabel("Business or brand name").fill("Harbour Coffee");
  await page
    .getByLabel("What does your business do, and for whom?")
    .fill("Specialty coffee for commuters in Lagos.");
  await page.getByLabel("Where is the business today?").click();
  await page.getByRole("option").first().click();
  await page.getByRole("button", { name: "Continue" }).last().click();

  await page.getByRole("radio", { name: "No" }).check();
  await page.getByRole("button", { name: "Continue" }).last().click();

  await page.getByRole("checkbox").first().check();
  await page
    .getByRole("group", { name: /Which words/ })
    .getByRole("checkbox")
    .first()
    .check();
  await page.getByRole("button", { name: "Review" }).last().click();
  await expect(page).toHaveURL(/\/review/);

  // Submitting needs an account: sign up from here.
  await page.getByRole("link", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/auth\/sign-up/);
  await page.getByLabel("Full name").fill("Tolu Bankole");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Phone number").fill(phone);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/auth\/verify-email/);

  // The confirmation link from the local inbox.
  await page.goto(await emailLink(email, "Confirm"));
  await expect(page).toHaveURL(/\/auth\/verify-phone/);
  const code = await phoneCode(phone);
  const codeBox = page.getByRole("textbox", { name: "Verification code" });

  // PRD §29: a wrong code is refused, and nothing the Guest entered is lost.
  // The code checks itself once all six digits are in.
  await codeBox.pressSequentially(code === "000000" ? "111111" : "000000");
  await expect(page.getByText(/That code isn't right\. 4 tries left\./)).toBeVisible();
  await expect(page).toHaveURL(/\/auth\/verify-phone/);

  await codeBox.click();
  for (let i = 0; i < 6; i++) await page.keyboard.press("Backspace");
  await codeBox.pressSequentially(code);

  // Back where they were, with the Guest's answers kept.
  await expect(page).toHaveURL(/\/ada\/brand-identity\/review/);
  await expect(page.getByText("Harbour Coffee")).toBeVisible();
  const terms = page.getByRole("checkbox", { name: "I've read these terms" });
  // "Submit Request" in the phone's sticky bar, "Submit Project Request" on wider screens.
  const submit = page
    .getByRole("button", { name: /^Submit (Project )?Request$/ })
    .filter({ visible: true })
    .first();

  // PRD §29 (D-070): Ada raises the Standard price while the Client is on Review.
  // Nothing is submitted until the Client has seen the new price.
  sql(`set session_replication_role = replica;
       update public.service_packages set amount_minor = amount_minor + 5000000
        where name = 'Standard' and service_id = (select s.id from public.services s
          join public.creative_profiles c on c.user_id = s.creative_id
         where c.username = 'ada' and s.slug = 'brand-identity');`);
  await terms.click();
  await submit.click();
  await expect(
    page.getByText("The price or terms changed since you opened this page.").first(),
  ).toBeVisible();
  expect(
    sql(`select count(*) from public.requests r join public.profiles p on p.id = r.client_id
          where p.email = ${lit(email)}`),
  ).toBe("0");
  await expect(page.getByText("₦500,000").filter({ visible: true }).first()).toBeVisible();
  await expect(terms).not.toBeChecked();

  await terms.click();
  await submit.click();
  await expect(page).toHaveURL(/\/ada\/brand-identity\/submitted\?ref=MG-/);
  await expect(
    page.getByRole("heading", { name: "Your Project Request is with Ada" }),
  ).toBeVisible();
  await expect(
    page.getByText(/Modgeto does not collect Client Project payments/).first(),
  ).toBeVisible();

  const reference = sql(`select r.reference from public.requests r
    join public.profiles p on p.id = r.client_id where p.email = ${lit(email)}`);
  expect(reference).toMatch(/^MG-/);
  expect(requestStatus(reference)).toBe("SUBMITTED");

  // The Client funnel's draft steps were recorded for this Service (D-079).
  for (const step of ["configuration_started", "brief_started", "brief_completed"]) {
    expect(
      Number(
        sql(`select count(*) from public.analytics_events
              where event_name = ${lit(step)} and occurred_at >= ${lit(started)}
                and properties ->> 'service_id' =
                    (select r.service_id::text from public.requests r where r.reference = ${lit(reference)})`),
      ),
      step,
    ).toBeGreaterThanOrEqual(1);
  }
});
