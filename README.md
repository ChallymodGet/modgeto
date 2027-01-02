# Modgeto

A link-first platform for independent Creatives: package Services, share one link, receive structured Client Requests, agree scope and price, record externally made commitment payments, and explicitly start Projects. Tagline: **One link to start working with you.**

## Read first

| File | What it is |
|---|---|
| `CLAUDE.md` | Locked stack, product rules, V1 boundary, voice, UI and accessibility rules. Binding. |
| `docs/01`–`docs/10` | Source of truth. `docs/10-decisions-log-v1.0.md` overrides 01–09 (D-001 to D-050). |
| `ROADMAP.md` | Phase-by-phase plan and status. Open questions at the end. |
| `AGENTS.md` | Next.js 16 note: read `node_modules/next/dist/docs/` before writing Next.js code. |

Rules that matter most: don't invent features; don't change product rules to simplify code; record new rulings in the decisions log; money is integer minor units; Client Project payments never touch Paystack; ask the owner before consequential changes (schema, auth, dependencies, accepted risks).

## Where the build is (21 Dec 2026)

- **Done and committed:** Phases 0–7 (UI on typed fixtures, domain logic with tests) and Phase 8a–8d-2 (Supabase schema, RLS, server-only transactional functions, pgTAP tests).
- **Done and committed (`be808d6`):** Phase 8e-1 (see the ROADMAP row), plus a code cleanup:
  - D-050: Start Project waits until every declared payment is answered (domain + migration `20261210000006`).
  - `@supabase/supabase-js`, generated types (`src/types/database.ts`), server-only anon client (`src/lib/supabase/public-client.ts`).
  - `src/features/data/supabase-repositories.ts`: with `DATA_SOURCE=supabase`, the public profile and Service pages read from Supabase; everything else stays on fixtures.
  - `supabase/seed.sql` generated from the fixtures (`src/lib/db/seed-from-fixtures.ts`); pgTAP files start from an empty database.
  - Cleanup removed unused code (`ScreenPlaceholder`, `signOut`, `otpSchema`, unused types, `ui/separator.tsx`) and the not-yet-used `@supabase/ssr`.
- **Phase 9a (sign-in):** real email/password sign-in with Supabase when `DATA_SOURCE=supabase` (D-052). See the ROADMAP row.
- **Phase 9b (phone codes):** done 22 Dec 2026 (`12ee8b4`, D-053). Termii voice calls for now, tested live on 22 Dec 2026; see the ROADMAP row.
- **Phase 9c (Guest drafts):** done 22 Dec 2026 (`c366c26`, D-054). A Guest's choices and Brief are saved on the server from their first choice and move to their account at sign-up or sign-in; see the ROADMAP row.
- **Phase 8e-2a (Creative profile on Supabase):** done 22 Dec 2026 (`f68b71b`, D-055). Onboarding, profile, availability, links, business preferences, payment methods and password changes save to Supabase; see the ROADMAP row.
- **Phase 8e-2b (Services on Supabase):** done 22 Dec 2026 (`9924340`, D-056). The Service Builder autosaves a private working copy; Publish and Publish changes write the checked Service; lifecycle actions, duplicate and reorder save to Supabase; see the ROADMAP row.
- **Phase 8e-2c-1 (Submit and Request reads on Supabase):** done 23 Dec 2026 (`77e0c61`, D-057). Submit is checked and priced on the server; Requests and Projects are read from Supabase; payment instructions reach the Client only at the payment stage; see the ROADMAP row.
- **Phase 8e-2c-2 (Request actions on Supabase):** done 23 Dec 2026 (D-057), commit `3f32051`. Every Request, payment and Project action is a checked Server Action; both sides see real names; see the ROADMAP row.
- **Phase 8e-2d (accounts, notifications and Subscription on Supabase):** done 23 Dec 2026 (D-058), commit `ab61656`. Notifications, email switches, a Client's name and the free Service are real; Subscription shows the real plan with changes off; see the ROADMAP row.
- **Phase 8e-2e (Admin on Supabase):** done 23 Dec 2026 (D-059), commit `eb6efee`. Admin reads and actions are real and checked on the server; suspended accounts are read-only with a notice. Phase 8e-2 is complete; see the ROADMAP.
- **Phase 10a (public images on Cloudflare R2):** done 23 Dec 2026 (D-060), commit `bf06c23`. Creatives upload a profile image, Service covers, work-sample and visual-example images; each is checked before it goes public. Run `pnpm files:start` for local storage; see the ROADMAP row.
- **Phase 10b (private files on Cloudflare R2):** done 23 Dec 2026 (D-061), commit `43e5d99`. Brief uploads, reply attachments and proof of payment are stored privately and can be downloaded, by the people on the Request only, once checked; until the scanner arrives they show as Processing. See the ROADMAP row.
- **Phase 10c (virus scanning):** done 23 Dec 2026 (D-062), commit `c64d43a`. Our own ClamAV scanner runs as a Vercel Daemon; private files become downloadable once scanned, and blocked files tell their uploader why. Run `pnpm scanner:start` for the local scanner; see the ROADMAP row.
- **Phase 11a (notifications, audit and analytics):** done 23 Dec 2026 (D-063), commit `6e1804f`. Each Request, payment and Project change tells the other person in-app, queues their email unless they turned it off, and is audited, all in the database; see the ROADMAP row.
- **Phase 11b (email with Brevo):** done 23 Dec 2026 (D-064), commit `6e5f8c3`. Queued emails go out right after each action and from a 5-minute schedule, with retries; locally they land in the Mailpit inbox with `EMAIL_DELIVERY=mailpit`. See the ROADMAP row.
- **Phase 12a (paying for capacity with Paystack):** done 23 Dec 2026 (D-065), commit `005a39c`. Creatives in Nigeria pay for more capacity by card on Paystack; capacity changes once Paystack confirms it. Run `pnpm paystack:local` with a test key for a local stand-in; see the ROADMAP row.
- **Phase 12b (renewals and scheduled changes):** done 23 Dec 2026 (D-066), commit `65a4493`. Paid capacity renews monthly with the saved card; a declined card gets 7 days and three retries before expiry; lowering capacity and cancelling take effect at the month's end. An hourly schedule runs `/api/jobs/billing`; see the ROADMAP row.
- **Phase 13 (Admin wiring):** complete. Capacity pricing stays read-only in V1 (D-046, confirmed 23 Dec 2026).
- **Phase 14a (limits and cleanup):** done 23 Dec 2026 (D-067), commit `c50046a`. Limits on Requests (10 an hour), messages (20 per Request an hour) and new Services (20 a day); a daily schedule runs `/api/jobs/cleanup` to delete old phone codes and rate-limit records; `/admin` is a real 404 for non-Admins. See the ROADMAP row.
- **Phase 14b (Turnstile and Guest clean-up):** done 24 Dec 2026 (D-068), commit `e6ec4dd`. A Cloudflare Turnstile check runs before a Guest session starts; Guests unused for 30 days are deleted with their drafts and files by the hourly `/api/jobs/cleanup`. Set `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` (Cloudflare's test keys work locally); see the ROADMAP row.
- **Phase 14c (account deletion):** done 24 Dec 2026 (D-069), commit `1127841`. People can delete their account once their Requests are closed and Projects completed; it is locked at once and anonymised 30 days later, keeping shared history for the other person. See the ROADMAP row.
- **Phase 14d-1 (release journeys):** done 24 Dec 2026 (D-070), commit `ef3f19a`. `pnpm e2e` runs the core Creative and Client journeys on phone and desktop against local Supabase; historical integrity and PRD §29 edge cases are tested, and three gaps are closed (price or terms changing on Review, Service link redirects, keeping a payment method). See the ROADMAP row.
- **Phase 14d-2 (accessibility and copy):** done 24 Dec 2026 (D-071), commit `624f182`. `pnpm e2e` also runs axe (WCAG 2.2 A/AA) on 47 core screens at phone and desktop size, plus keyboard and dialog-focus checks; the copy matches doc 09.
- **Phase 14d-3 (security review):** done 27 Dec 2026 (D-072), commit `fe21038`. No Critical or High findings; sign-in, sign-up and reset are limited and checked, production builds never log codes or emails, shared pages give real 404s and redirects, and database permissions are tightened with a test that keeps them so.
- **Phase 15a (launch preparation):** done 27 Dec 2026 (D-073), commit `c8648aa`. Seven launch categories in every database, payment details stay free text, and a separate launch switch (`PRODUCT_LAUNCHED`) that also gives the landing page its sign-up and sign-in links.
- **Phase 15b (legal pages):** done 27 Dec 2026 (D-074), commit `daad2b6`. Draft privacy notice, terms and refund policy at `/privacy`, `/terms` and `/refunds`, public before launch and noindex while drafts, with footer links on the landing page, storefronts and sign-in screens. Placeholders in [brackets] wait for the owner. Also fixed: the onboarding draft, with payment details, no longer stays in the browser after onboarding or sign-out.
- **Phase 15c (error monitoring):** done 29 Dec 2026 (D-075), commit `e8e1339`. Sentry receives errors from the server and the browser, only from production builds with a DSN, carrying the account id and nothing else about the person.
- **Phase 15d (backups):** done 29 Dec 2026 (D-076), commit `b93f9f3`. `pnpm db:backup` and `pnpm db:restore-check`, with a restore runbook in `docs/runbooks/backups.md`. Supabase's documented dump alone would restore with anonymous visitors able to change and empty every table, and without the sign-up trigger; the backup carries both.
- **Phase 15e (renewal day):** done 29 Dec 2026 (D-077), commit `a3267ac`. Paid periods renew on the day the billing cycle began, or the month's last day when the month is shorter.
- **Phase 15f (unused images):** done 29 Dec 2026 (D-078), commit `85936b0`. The hourly cleanup deletes public images nothing uses once they are more than 7 days old; Request snapshots keep theirs.
- **Phase 15g (funnel analytics):** done 30 Dec 2026 (D-079), commit `a1e8e57`. Daily view counts for public pages with nothing about the visitor, plus the remaining Client, Creative and commercial funnel steps. No screen in V1.
- **Phase 15h (file backups):** done 30 Dec 2026 (D-080), committed `137dd45`. `pnpm files:backup` copies the stored files weekly with a read-only token; deleted files stay in the copy for 90 days.
- **Phase 15i (token reference):** done 1 Jan 2027, committed `f3e1a51`. `/dev/tokens` shows the design tokens as defined in code; a test keeps it in step with `globals.css`.
- **Phase 15j (Admin Insights):** done 1 Jan 2027 (D-081), committed `2af55f1`. `/admin/insights` shows growth, funnels, core metrics and system health to Admins, as totals only.
- **Phase 15k (pre-launch review fixes):** done 1 Jan 2027 (D-082), committed `f6f05a2`. Launch fails closed, actions wait for launch, the database checks proposal totals, sign-in limits can't lock people out, plus HSTS, wording fixes and launch runbook steps.
- **Next:** the launch settings, the real-phone pass (RC-010) and a screen-reader check.

## Waiting on the owner

Every step below, in order and with a check for each, is in [`docs/runbooks/launch.md`](docs/runbooks/launch.md) (commit `abdf8e5`; domain steps added in `1e49e74`).

- Legal pages (D-074): fill in the [bracketed placeholders] in `/privacy`, `/terms` and `/refunds`, have them reviewed, then set `LEGAL_DRAFT = false` in `src/lib/legal.ts`.
- Sentry (D-075): create the project, set `NEXT_PUBLIC_SENTRY_DSN` (and `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN` for source maps) in Vercel, turn on "Prevent storing of IP addresses", and send a test error after deploying.
- Backups (D-076): Supabase Pro or above for daily backups, `SUPABASE_DB_URL` in `.env.local`, then `pnpm db:backup`, `pnpm db:restore-check` and `pnpm files:backup` (read-only `R2_BACKUP_*` token, D-080) weekly, stored encrypted off this computer.
- At launch: `PRODUCT_LAUNCHED=true` in Vercel Production (with `ENABLE_DEV_ROUTES` unset there), then redeploy (D-073).
- Before launch, on real phones: the core Creative and Client journeys (RC-010), as in `e2e/README.md`.
- Before launch, on the hosted Supabase project: Brevo as the custom SMTP, the email templates from `supabase/templates/`, the site URL and redirect URLs, email confirmation on, anonymous sign-ins on (Guests), and higher anonymous and sign-in/sign-up rate limits, because the server calls Supabase Auth for everyone (D-054).
- Phone codes: before launch, the Termii and `SUPABASE_SERVICE_ROLE_KEY` values in Vercel. For texts instead of calls: CAC registration, a website with a Nigerian address, and the saved "Modgeto" Sender ID request finished in Termii (2–4 weeks).
- Numbers outside Nigeria: Termii coverage must be checked and added to `PHONE_CODE_COUNTRIES` before international Creatives and Clients can verify (tracked risk, §6 of the decisions log).

## Running it

Requirements: Node 22+, pnpm, Docker Desktop (for local Supabase).

```bash
pnpm install
pnpm dev                 # app on fixtures (default)
pnpm typecheck && pnpm lint && pnpm format:check && pnpm test && pnpm build
```

Local database:

```bash
pnpm db:start            # local Supabase in Docker
pnpm db:reset            # apply migrations + seed
pnpm db:test             # pgTAP tests (never run against a linked/remote project)
pnpm exec supabase db lint --level warning
pnpm db:types            # regenerate src/types/database.ts after a migration
pnpm e2e                 # release journeys in Chrome (resets the local database; see e2e/README.md)
pnpm db:seed             # regenerate supabase/seed.sql after changing fixtures
```

To read public pages from the local database and use real sign-in, set in `.env.local` (values from `pnpm exec supabase status`; never commit them): `DATA_SOURCE=supabase`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Run the app at `http://127.0.0.1:3000` (the address local Supabase allows in emailed links). Phone codes also need `SUPABASE_SERVICE_ROLE_KEY` (from the same status output). Without `PHONE_CODE_DELIVERY=termii` they are printed in the terminal running the app. Seeded accounts have no passwords: sign up a new account and open its emails in the local mailbox at `http://127.0.0.1:54324`. The same two variables enable the integration test in `src/features/data/supabase-repositories.integration.test.ts` (skipped otherwise).

## Conventions

- `src/lib/domain`: framework-free pricing, money and state machines (unit-tested). Screens import data only via `src/features/data`.
- Database writes that span tables are SECURITY DEFINER functions callable only by the service role (D-048); errors raise `P0001` with a stable code as the message.
- Every table has RLS; a Vitest check enforces it and mirrors domain enums, capacity prices and the file allowlist into the migrations (`src/lib/db/migrations.test.ts`).
- Before handing work back, run every check above plus `pnpm audit --prod` (2 accepted moderate advisories, D-044) and a secret scan; never commit `.env*` values or Supabase keys.
