/**
 * RC-004 Request processing, RC-005 external payment, RC-006 Project Start and
 * RC-007 Project Close, on the seeded Requests (supabase/seed.sql).
 */
import { expect, test } from "@playwright/test";
import { prepareAccount, requestId, requestStatus, signIn, sql } from "./support/helpers";

const ADA = "ada@example.com";

test.beforeAll(() => {
  for (const email of [ADA, "kemi@example.com", "daniel@example.com", "priya@example.com"]) {
    prepareAccount(email);
  }
});

const creativeRequest = (ref: string) => `/app/creative/requests/${requestId(ref)}`;
const clientRequest = (ref: string) => `/app/client/requests/${requestId(ref)}`;

test("RC-004: the Creative accepts a submitted Request", async ({ page }) => {
  await signIn(page, ADA);
  await page.goto(creativeRequest("MG-1041"));
  await page.getByRole("button", { name: "Accept Request" }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Accept Request" }).click();
  await expect(page.getByText(/You accepted/)).toBeVisible();
  expect(requestStatus("MG-1041")).not.toBe("SUBMITTED");
});

test("RC-004: the Creative declines a Request and the Client sees why", async ({ page }) => {
  await signIn(page, ADA);
  await page.goto(creativeRequest("MG-1042"));
  await page.getByRole("button", { name: "Decline Request" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Reason for the Client").fill("My calendar is full until March.");
  await dialog.getByRole("button", { name: "Decline Request" }).click();
  await expect.poll(() => requestStatus("MG-1042")).toBe("DECLINED");

  await signIn(page, "daniel@example.com");
  await page.goto(clientRequest("MG-1042"));
  await expect(page.getByText("My calendar is full until March.")).toBeVisible();
});

test("RC-004: clarification, a quote, then the final terms", async ({ page }) => {
  // MG-1045: Ada asked Daniel a question.
  await signIn(page, "daniel@example.com");
  await page.goto(clientRequest("MG-1045"));
  await page.getByLabel(/^Reply to /).fill("The launch date is 12 March.");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect.poll(() => requestStatus("MG-1045")).not.toBe("CLARIFICATION_REQUESTED");

  await signIn(page, ADA);
  await page.goto(creativeRequest("MG-1045"));
  await expect(page.getByText("The launch date is 12 March.")).toBeVisible();
  await page.getByRole("button", { name: "Send Quote" }).first().click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Price (NGN)").fill("400000");
  await sheet.getByLabel("Note for the Client").fill("A faster timeline needs a second designer.");
  await sheet.getByRole("button", { name: "Send Quote" }).click();
  await expect.poll(() => requestStatus("MG-1045")).toBe("AWAITING_CLIENT/QUOTE_PROPOSED");

  await signIn(page, "daniel@example.com");
  await page.goto(clientRequest("MG-1045"));
  await page.getByRole("button", { name: "Accept Quote" }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Accept Quote" }).click();
  // The quote set the price, so the final terms are accepted explicitly (D-002).
  await expect.poll(() => requestStatus("MG-1045")).toBe("AWAITING_TERMS");
  await page.reload();
  await page
    .getByRole("checkbox", { name: "I've read and accept these terms for this Project" })
    .click();
  await page.getByRole("button", { name: "Accept Terms" }).click();
  await expect.poll(() => requestStatus("MG-1045")).toMatch(/AWAITING_COMMITMENT|READY_TO_START/);
});

test("RC-004: the Creative revises an open change proposal", async ({ page }) => {
  // MG-1044: Ada proposed changes to Kemi's Request; she revises them.
  const reference = "MG-1044";
  const proposals = () =>
    sql(`select string_agg(status::text, ',' order by created_at) from public.commercial_proposals
          where request_id = '${requestId(reference)}'`);
  const before = proposals();
  await signIn(page, ADA);
  await page.goto(creativeRequest(reference));
  await page.getByRole("button", { name: "Revise proposal" }).click();
  const sheet = page.getByRole("dialog");
  await sheet
    .getByRole("textbox", { name: /^Price/ })
    .first()
    .fill("320000");
  await sheet.getByLabel("Note for the Client").fill("Revised after our call.");
  await sheet.getByRole("button", { name: "Send Changes" }).click();
  // The earlier proposal is superseded, not edited; the Client sees one open proposal.
  await expect.poll(proposals).not.toBe(before);
  expect(
    proposals()
      .split(",")
      .filter((s) => s === "PROPOSED"),
  ).toHaveLength(1);
  expect(proposals()).toContain("SUPERSEDED");
  expect(requestStatus(reference)).toBe("AWAITING_CLIENT/CHANGES_PROPOSED");
});

test("RC-005: payment is declared, confirmed in part, then in full", async ({ page }) => {
  // MG-1048: Kemi declared the ₦190,000 commitment; Ada received only part of it.
  await signIn(page, ADA);
  await page.goto(creativeRequest("MG-1048"));
  await page.getByLabel("Amount received (NGN)").fill("100000");
  await page.getByRole("button", { name: "Confirm Amount Received" }).click();
  await expect.poll(() => requestStatus("MG-1048")).toBe("PARTIALLY_CONFIRMED");

  // Kemi declares the rest; Modgeto never collects it.
  await signIn(page, "kemi@example.com");
  await page.goto(clientRequest("MG-1048"));
  await expect(
    page.getByText("Modgeto does not collect Client Project payments").first(),
  ).toBeVisible();
  await page.getByRole("button", { name: "I've made the payment" }).click();
  await page.getByRole("radio", { name: "Bank transfer (Naira)" }).check();
  await page.getByLabel("Amount paid (NGN)").fill("90000");
  await page.getByRole("button", { name: "I've Made the Payment" }).click();
  await expect.poll(() => requestStatus("MG-1048")).toBe("AWAITING_PAYMENT_CONFIRMATION");

  await signIn(page, ADA);
  await page.goto(creativeRequest("MG-1048"));
  await page.getByLabel("Amount received (NGN)").fill("90000");
  await page.getByRole("button", { name: "Confirm Amount Received" }).click();
  await expect.poll(() => requestStatus("MG-1048")).toBe("READY_TO_START");
});

test("RC-006: only the Creative starts a Ready-to-Start Request", async ({ page }) => {
  await signIn(page, "priya@example.com");
  await page.goto(clientRequest("MG-1050"));
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Start Project" })).toHaveCount(0);

  await signIn(page, ADA);
  await page.goto(creativeRequest("MG-1050"));
  await page.getByRole("button", { name: "Start Project" }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Start Project" }).click();
  await expect.poll(() => requestStatus("MG-1050")).toBe("CONVERTED_TO_PROJECT");
  expect(
    sql(`select status from public.projects where request_id = '${requestId("MG-1050")}'`),
  ).toBe("ACTIVE");
});

test("RC-007: only the Creative closes an Active Project", async ({ page }) => {
  const project = sql(
    `select id from public.projects where request_id = '${requestId("MG-1051")}'`,
  );
  await signIn(page, "daniel@example.com");
  await page.goto(`/app/client/projects/${project}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Close Project" })).toHaveCount(0);

  await signIn(page, ADA);
  await page.goto(`/app/creative/projects/${project}`);
  await page.getByRole("button", { name: "Close Project" }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Close Project" }).click();
  await expect
    .poll(() => sql(`select status from public.projects where id = '${project}'`))
    .toBe("COMPLETED");
});
