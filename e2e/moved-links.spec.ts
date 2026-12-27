/**
 * PRD §29: changed links keep working. An old Service link (D-070) and an old
 * username (D-047) lead to the new address, including the configure steps,
 * with real HTTP statuses on the shared pages (D-072).
 */
import { expect, test } from "@playwright/test";
import { sql } from "./support/helpers";

test("old Service links and usernames lead to the new address", async ({ page }) => {
  // Sola's live Service moves to a new link; the trigger holds the old one.
  const [username, slug] = sql(`select c.username || '|' || s.slug from public.services s
      join public.creative_profiles c on c.user_id = s.creative_id
     where c.username = 'sola' and s.lifecycle = 'PUBLISHED' limit 1`).split("|");
  const newSlug = `${slug}-studio`;
  sql(`update public.services set slug = '${newSlug}'
        where slug = '${slug}' and creative_id = (select user_id from public.creative_profiles
          where username = '${username}')`);

  await page.goto(`/${username}/${slug}`);
  await expect(page).toHaveURL(new RegExp(`/${username}/${newSlug}$`));
  // A real HTTP redirect, so link previews and search engines follow it (D-072).
  const moved = await page.request.get(`/${username}/${slug}`, { maxRedirects: 0 });
  expect(moved.status()).toBe(307);
  expect(moved.headers().location).toMatch(new RegExp(`/${username}/${newSlug}$`));
  await page.goto(`/${username}/${slug}/configure`);
  await expect(page).toHaveURL(new RegExp(`/${username}/${newSlug}/configure$`));

  // Then the username changes too.
  sql(`set session_replication_role = replica;
       insert into public.username_redirects (old_username, creative_id, created_at, expires_at)
       select username, user_id, now(), now() + interval '12 months'
         from public.creative_profiles where username = '${username}';
       update public.creative_profiles set username = '${username}-studio' where username = '${username}';`);
  await page.goto(`/${username}`);
  await expect(page).toHaveURL(new RegExp(`/${username}-studio$`));
  expect((await page.request.get(`/${username}`, { maxRedirects: 0 })).status()).toBe(307);
  await page.goto(`/${username}/${slug}`);
  await expect(page).toHaveURL(new RegExp(`/${username}-studio/${newSlug}$`));

  // A username that never existed shows "Page not found" with a real 404 (D-072).
  const missing = await page.goto("/nobody-ever-here");
  expect(missing?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  // An unknown Service of a real Creative shows the friendly page, kept out of search.
  await page.goto("/ada/no-such-service-here");
  await expect(page.getByRole("heading", { name: "This Service isn't available" })).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});
