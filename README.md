# Modgeto

A link-first platform for independent Creatives: package Services, share one link, receive structured Client Requests, agree scope and price, record externally made commitment payments, and explicitly start Projects. Tagline: **One link to start working with you.**

## Read first

| File | What it is |
|---|---|
| `CLAUDE.md` | Locked stack, product rules, V1 boundary, voice, UI and accessibility rules. Binding. |
| `docs/01`–`docs/10` | Source of truth. `docs/10-decisions-log-v1.0.md` overrides 01–09 (D-001 to D-050). |
| `ROADMAP.md` | Phase-by-phase plan and status. Open questions Q6–Q12 at the end. |
| `AGENTS.md` | Next.js 16 note: read `node_modules/next/dist/docs/` before writing Next.js code. |

Rules that matter most: don't invent features; don't change product rules to simplify code; record new rulings in the decisions log; money is integer minor units; Client Project payments never touch Paystack; ask the owner before consequential changes (schema, auth, dependencies, accepted risks).

## Where the build is (16 Dec 2026)

- **Done and committed:** Phases 0–7 (UI on typed fixtures, domain logic with tests) and Phase 8a–8d-2 (Supabase schema, RLS, server-only transactional functions, pgTAP tests). Last commit: `0659182` (8d-2).
- **Done, not yet committed:** Phase 8e-1 (see the ROADMAP row), plus a code cleanup:
  - D-050: Start Project waits until every declared payment is answered (domain + migration `20261210000006`).
  - `@supabase/supabase-js`, generated types (`src/types/database.ts`), server-only anon client (`src/lib/supabase/public-client.ts`).
  - `src/features/data/supabase-repositories.ts`: with `DATA_SOURCE=supabase`, the public profile and Service pages read from Supabase; everything else stays on fixtures.
  - `supabase/seed.sql` generated from the fixtures (`src/lib/db/seed-from-fixtures.ts`); pgTAP files start from an empty database.
  - Cleanup removed unused code (`ScreenPlaceholder`, `signOut`, `otpSchema`, unused types, `ui/separator.tsx`) and the not-yet-used `@supabase/ssr`.
- **Next:** Phase 9 (Supabase Auth email/password, Termii phone OTP, route protection, guest draft merge). Add `@supabase/ssr` then (already approved). Then 8e-2: personal reads as the signed-in user, every Request action as a checked Server Action, and the roadmap's security gates.

## Waiting on the owner

- Commit and push the 8e-1 work (only on an explicit "commit and push").
- D-044 accepted risk #1 expires "Phase 8"; the fix now lands in 8e-2 (after Phase 9). Proposed: restate the expiry as "8e-2, before any real Creative or Client data". Not changed yet.
- Open questions Q6, Q7, Q8, Q10, Q12 (ROADMAP), and account deletion with Request history.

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
pnpm db:seed             # regenerate supabase/seed.sql after changing fixtures
```

To read public pages from the local database, set in `.env.local` (values from `pnpm exec supabase status`; never commit them): `DATA_SOURCE=supabase`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`. The same two variables enable the integration test in `src/features/data/supabase-repositories.integration.test.ts` (skipped otherwise).

## Conventions

- `src/lib/domain`: framework-free pricing, money and state machines (unit-tested). Screens import data only via `src/features/data`.
- Database writes that span tables are SECURITY DEFINER functions callable only by the service role (D-048); errors raise `P0001` with a stable code as the message.
- Every table has RLS; a Vitest check enforces it and mirrors domain enums, capacity prices and the file allowlist into the migrations (`src/lib/db/migrations.test.ts`).
- Before handing work back, run every check above plus `pnpm audit --prod` (2 accepted moderate advisories, D-044) and a secret scan; never commit `.env*` values or Supabase keys.
