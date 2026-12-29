/**
 * D-074: the privacy notice, terms and refund policy are linked from the landing
 * page, storefronts and sign-up, and stay noindex while they are drafts.
 */
import { expect, test } from "@playwright/test";

const PAGES = [
  { link: "Privacy", path: "/privacy", heading: "Privacy notice" },
  { link: "Terms", path: "/terms", heading: "Terms of use" },
  { link: "Refunds", path: "/refunds", heading: "Refund policy" },
];

for (const from of ["/", "/ada", "/auth/sign-up"]) {
  test(`legal links in the footer of ${from}`, async ({ page }) => {
    await page.goto(from);
    const legal = page.getByRole("navigation", { name: "Legal" });
    for (const { link, path } of PAGES) {
      await expect(legal.getByRole("link", { name: link })).toHaveAttribute("href", path);
    }
  });
}

test("each legal page opens from the landing page and is marked as a draft", async ({ page }) => {
  for (const { link, path, heading } of PAGES) {
    await page.goto("/");
    await page.getByRole("navigation", { name: "Legal" }).getByRole("link", { name: link }).click();
    await expect(page).toHaveURL(path);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    await expect(page.getByText("Draft for review")).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  }
});

test("the refund policy says Client Project payments aren't collected by Modgeto", async ({
  page,
}) => {
  await page.goto("/refunds");
  await expect(page.getByText("Client Project payments are not covered.")).toBeVisible();
  await expect(page.getByText(/Modgeto doesn.t collect them/)).toBeVisible();
});
