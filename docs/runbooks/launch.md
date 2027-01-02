# Launch runbook

Everything that has to be set up outside the code before Modgeto opens, in the order to do it, with a check for each step. The code is finished. This is settings and accounts only.

Keep every key, password and connection string out of chat and out of this repository. They go only into the provider dashboards, Vercel's Environment Variables, or `.env.local` on your own computer.

Each step names the decision behind it (D-0xx in `docs/10-decisions-log-v1.0.md`).

## 0. Accounts and the domain

- [ ] Register `modgeto.com` (or the final domain). Every later step uses it as `SITE_URL`, for example `https://modgeto.com`.
  - Buy it through **Cloudflare Registrar**: an R2 custom files domain (step 2.2) only works when Cloudflare manages the domain's DNS, and Cloudflare charges the registry price with no markup.
  - Point it at Vercel: add `modgeto.com` and `www.modgeto.com` under Vercel Project → Settings → Domains, then create the records Vercel shows in Cloudflare DNS with the proxy **off** ("DNS only", grey cloud). Vercel issues the HTTPS certificate itself.
  - **Check:** the domain resolves, and `https://modgeto.com` shows the prelaunch page with a valid certificate.
- [ ] Accounts ready: Vercel, Supabase, Cloudflare (R2 and Turnstile), Brevo, Paystack, Termii, Sentry.
- [ ] Paystack compliance fully approved. US dollars stay off until Paystack enables them.

## 1. Supabase (hosted project)

1. [ ] Create the project on the **Pro plan or above** (daily backups, D-076). Pick the region closest to most users and note it; the file scanner should run near it (step 8).
2. [ ] Apply the migrations from this repository: `pnpm exec supabase link --project-ref <ref>`, then `pnpm exec supabase db push`. **Never run `supabase test db --linked`**: the tests empty tables.
3. [ ] Authentication → URL configuration:
   - Site URL: `SITE_URL`.
   - Redirect URLs: only `SITE_URL` paths, for example `https://modgeto.com/auth/**`. No wildcard domains (D-072).
4. [ ] Authentication → Sign in / providers:
   - Email/password on, **Confirm email** on. Every social provider stays off.
   - **Anonymous sign-ins on**: Guests need them (D-054).
   - **Secure password change** on (D-072).
   - Passwords: minimum length **8**, matching the app's own rule, and **Prevent use of leaked passwords** on (D-082).
5. [ ] Authentication → Emails:
   - SMTP: Brevo's SMTP relay as a custom SMTP, with the **verified domain address** from step 3 as the sender (for example `hello@modgeto.com`). A Gmail sender fails DMARC through Brevo and lands in spam (D-082).
   - Templates: paste `supabase/templates/confirmation.html` (subject "Confirm your email for Modgeto") and `supabase/templates/recovery.html` (subject "Reset your Modgeto password").
   - Email link expiry: 24 hours (86400 seconds), as locally (D-041).
6. [ ] Authentication → Rate limits: raise **anonymous sign-ins** (local uses 1000 an hour) and **sign-ups and sign-ins** (local uses 30 per 5 minutes). The server calls Supabase Auth for everyone, so Supabase sees one address. Modgeto applies its own per-visitor limits (D-054, D-072).
7. [ ] Note three values for Vercel: Project URL, anon key, service role key (Settings → API). The service role key is server-only.
8. [ ] Admin account safety (D-082): the Admin account uses a long password used nowhere else, kept in a password manager. Turn on two-factor sign-in for the Supabase, Vercel, Cloudflare, Paystack, Brevo, Termii, Sentry and GitHub accounts, and the email account behind them.
9. [ ] After the first person signs up for real, make the first Admin in the SQL editor (there is no screen for this, D-019):
   `insert into public.admin_users (user_id, note) select id, 'Founder' from auth.users where email = '<your email>';`

**Check:** in the SQL editor, `select count(*) from public.service_categories;` returns the seven launch categories (D-073).

## 2. Cloudflare R2 (file storage)

1. [ ] Two buckets: one public (images) and one private (Brief files, attachments, payment evidence) (D-060, D-061).
2. [ ] Public bucket: connect its **own custom domain** (for example `files.modgeto.com`, never the site's domain), and add a response header rule `X-Content-Type-Options: nosniff`.
3. [ ] Private bucket: no public access. CORS allows `PUT` from `SITE_URL` only. No CORS for `GET` is needed (downloads are redirects).
4. [ ] Lifecycle rule on both buckets: delete objects under `incoming/` after 1 day.
5. [ ] An API token with Object Read & Write on these two buckets only. Note the account endpoint (`https://<account id>.r2.cloudflarestorage.com`), access key id and secret.
6. [ ] A second, **read-only** token (Object Read on both buckets) for `pnpm files:backup`, kept in `.env.local` only, never in Vercel (D-080). Turn on two-factor sign-in for the Cloudflare account.

**Check after deploy:** upload a profile photo; it shows on the public profile from the files domain. Upload a Brief file as a Client; it shows "Processing" and then becomes downloadable (step 8's scanner).

## 3. Brevo (email)

1. [ ] Verify the sender address.
2. [ ] Authenticate the sending domain: SPF, DKIM and DMARC records at the domain's DNS (D-064).
3. [ ] Create an API key (for Vercel) and SMTP credentials (for Supabase step 1.5).

**Check after deploy:** sign up with a new address. The confirmation email arrives from Modgeto in the Modgeto wording, and its link opens `/auth/confirm` on `SITE_URL`.

## 4. Cloudflare Turnstile (bot checks)

1. [ ] Create a widget for the site's domain (Managed mode). Note the site key and secret key (D-068, D-072).

Without both keys, any production build, Preview included, starts no Guest sessions and refuses sign-up, sign-in and password reset.

## 5. Termii (phone codes)

1. [ ] Note the account's base URL and API key (D-053).
2. [ ] Voice codes work now (`PHONE_CODE_CHANNEL=voice`). Text messages need the approved "Modgeto" Sender ID first (CAC registration, 2–4 weeks).
3. [ ] Numbers outside Nigeria: test delivery and add their country codes to `PHONE_CODE_COUNTRIES` before inviting international users (tracked risk).
4. [ ] When the Sender ID is approved: set `PHONE_CODE_CHANNEL=sms` and `TERMII_SENDER_ID` (the approved ID) in Vercel, and redeploy. Leave `TERMII_SMS_ROUTE` empty: codes go by Termii's DND route, which reaches numbers that block promotional texts. Without the Sender ID no text is sent.

## 6. Paystack (Creative subscriptions only)

1. [ ] Webhook URL: `<SITE_URL>/api/paystack/webhook` (D-065).
2. [ ] Note the **live** secret key for Vercel. Paystack handles platform subscriptions only, never Client Project payments.
3. [ ] For the Preview journeys (step 9): in Paystack's **test mode**, set the webhook URL to the Preview's `<address>/api/paystack/webhook`, so test payments reach the Preview and never production.

**Check after deploy:** a Creative upgrades capacity with a real card for the smallest amount; the Subscription page shows the new capacity, and the billing record appears.

## 7. Sentry (errors)

1. [ ] Create the project. In its settings turn on **Prevent storing of IP addresses** and keep the data scrubber on (D-075).
2. [ ] Pick the data region and retention, and fill the matching placeholders in the privacy notice (step 10).
3. [ ] Note the DSN, and for readable stack traces the org slug, project slug and an auth token.

## 8. Vercel

1. [ ] Import the repository; framework Next.js; Node 22 or later.
2. [ ] Domain: add `SITE_URL`'s domain; HTTPS is automatic.
3. [ ] Environment Variables (Production, and Preview where noted):

   | Variable | Value | Preview too |
   |---|---|---|
   | `SITE_URL` | the site address | its own Preview address |
   | `DATA_SOURCE` | `supabase` | yes |
   | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | from step 1.7 | a separate Supabase project: Preview code must never hold the live service role key |
   | `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | step 4 | yes |
   | `PHONE_CODE_DELIVERY` | `termii` | yes |
   | `PHONE_CODE_CHANNEL`, `PHONE_CODE_COUNTRIES` | `voice`, `234` | yes |
   | `TERMII_BASE_URL`, `TERMII_API_KEY` | step 5 | yes |
   | `FILES_ENDPOINT`, `FILES_ACCESS_KEY_ID`, `FILES_SECRET_ACCESS_KEY` | step 2 | yes |
   | `FILES_REGION` | `auto` | yes |
   | `FILES_PUBLIC_BUCKET`, `FILES_PRIVATE_BUCKET`, `FILES_PUBLIC_URL` | step 2 | yes |
   | `EMAIL_DELIVERY` | `brevo` | yes |
   | `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME` | step 3 (the verified domain address; production sends nothing without it), `Modgeto` | yes |
   | `CRON_SECRET` | 16+ random characters | no |
   | `PAYSTACK_SECRET_KEY` | step 6 (leave `PAYSTACK_BASE_URL` empty) | test key only |
   | `SUBSCRIPTION_USD_ENABLED` | empty until Paystack takes dollars | no |
   | `NEXT_PUBLIC_SENTRY_DSN` | step 7 | yes |
   | `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN` | step 7 | yes |
   | `PRODUCT_LAUNCHED` | empty until step 10 | no |
   | `ENABLE_DEV_ROUTES` | never set in Production | only with Vercel Deployment Protection on |

   Production builds never log phone codes or emails: without `termii` and `brevo` they send nothing (D-072). At launch the product opens only with `DATA_SOURCE=supabase`; if a required setting is missing, the function logs say `[launch] Required settings are missing or wrong:` with the names (D-082).
4. [ ] Schedules (`vercel.json`): email every 15 minutes, billing and cleanup hourly. Hobby gives every schedule a 15-minute jitter window and refuses anything more frequent; on Pro, `send-emails` can go back to every 5 minutes (D-064).
5. [ ] File scanner daemon (`vercel.json`): set its region to the one nearest the Supabase region from step 1.1 (it starts as `iad1`), and check the plan's daemon quota covers one always-on 2 GB instance (D-062). It takes the Production variables above (`NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, the `FILES_*` values), so it scans the Production project, and it won't start without them. Daemons run for Production only: files uploaded on a Preview stay "Processing" there (D-082).
6. [ ] Deploy.

**Checks after the first deploy:**
- The landing page loads at `SITE_URL`; `/app`, `/auth` and storefronts answer "Page not found" (the launch switch is off).
- Vercel → Observability → Schedules: each schedule's last run returns 200.
- The scanner's logs show `started` and no repeated `clamd_unavailable` after its first 5 minutes.
- Send one test error and check it arrives in Sentry: on the site, in the browser console, run `setTimeout(() => { throw new Error("Sentry test") })`.

## 9. Before opening: run the journeys for real

On a Preview with Vercel Deployment Protection on and `ENABLE_DEV_ROUTES=true` (Paystack in test mode there):

- [ ] RC-010 on real phones (iOS Safari and Android Chrome): a Creative signs up, verifies email and phone, onboards and publishes a Service; a Guest configures, writes the Brief, signs up and submits; the Creative accepts, the Client declares payment, the Creative confirms and starts the Project (`e2e/README.md`).
- [ ] A screen-reader pass (VoiceOver and TalkBack) on the same journey, plus 200% zoom.
- [ ] A Paystack test-card upgrade. The live-card check (step 6) happens right after step 10.
- [ ] `pnpm audit --prod`: every finding must be fixed or listed in the D-044 accepted-risks table, and entries that expire at launch (the `glob` advisories through Sentry) are fixed or re-approved.

## 10. Legal pages and the launch switch

1. [ ] Fill every [bracketed placeholder] in `/privacy`, `/terms` and `/refunds`: operator name and address, hosting region and transfer safeguard, retention of shared records, minimum age, refund claim window, liability and dispute terms, and Sentry's region and retention (D-074, D-075).
2. [ ] Have them reviewed, then in `src/lib/legal.ts` set `LEGAL_DRAFT = false` and update `LEGAL_UPDATED`; commit and deploy.
3. [ ] Set `PRODUCT_LAUNCHED=true` in Vercel Production and redeploy (D-073).

**Check:** the landing page shows Sign up and Sign in; a storefront like `/<username>` opens; the legal pages no longer say "Draft for review" and are no longer marked noindex.

## 11. After launch

- [ ] First hosted backup: put `SUPABASE_DB_URL` (session pooler) and the `R2_BACKUP_*` values in `.env.local`, run `pnpm db:backup`, `pnpm db:restore-check` and `pnpm files:backup`, then weekly. Store backups encrypted, off this computer (`docs/runbooks/backups.md`).
- [ ] Watch for the first week: Sentry, Vercel function logs, the scanner's logs, Brevo's delivery log, and Paystack's webhook log.
