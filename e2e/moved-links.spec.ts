/**
 * PRD §29: changed links keep working. An old Service link (D-070) and an old
 * username (D-047) lead to the new address, including the configure steps.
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
  await page.goto(`/${username}/${slug}`);
  await expect(page).toHaveURL(new RegExp(`/${username}-studio/${newSlug}$`));

  // A username that never existed still shows "Page not found". (The status is
  // 200: the profile streams inside Suspense, so the not-found page arrives
  // after the headers. That predates this change.)
  await page.goto("/nobody-ever-here");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
});
