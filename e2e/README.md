# Release journeys (Phase 14d-1, D-070)

Playwright runs the V1 release journeys against the **local** Supabase stack in the Chrome installed on this machine, once at phone size (390 × 844, touch) and once at desktop size (1366 × 900). Each size starts from a fresh `supabase db reset`, so never point it at a hosted project.

```bash
pnpm db:start   # local Supabase in Docker
pnpm e2e        # starts its own dev server on http://127.0.0.1:3100
```

- Emails are read from the local inbox (Mailpit) and phone codes from the dev server's log in `e2e/.output/server.log` (`PHONE_CODE_DELIVERY=log`). Nothing is sent.
- Seeded accounts get the password in `support/local-env.ts` for the run; the Supabase keys are read from `supabase status` and never stored.
- Failures keep a screenshot, a page snapshot and a trace in `e2e/.output/` (ignored by git). `pnpm exec playwright show-report e2e/.output/report` opens the report.
- GitHub CI doesn't run these: they need the local Supabase stack.

## Release criteria

| Criterion | Where |
| --- | --- |
| RC-001 Creative journey | `creative-journey.spec.ts` |
| RC-002 Client journey (Guest progress kept through sign-up and verification) | `client-journey.spec.ts` |
| RC-003 Pricing | `src/lib/domain/pricing.test.ts`, `money.test.ts`, `scenarios.test.ts`; the server re-prices at submission (`reviewed.test.ts`) |
| RC-004 Request processing (accept, changes, quote, revise, decline) | `request-processing.spec.ts`, `requests.test.sql` |
| RC-005 External payment | `request-processing.spec.ts`, `payments_projects.test.sql`, `start_rule.test.sql` |
| RC-006 / RC-007 Only the Creative starts and closes | `request-processing.spec.ts`, `payments_projects.test.sql` |
| RC-008 Subscription | `subscriptions`, `subscription_checkout`, `subscription_renewals` pgTAP; `capacity.test.ts`, `plan.test.ts` |
| RC-009 Historical integrity | `historical_integrity.test.sql` |
| RC-010 Mobile parity | Every journey here runs at phone size; a pass on real phones is a manual check before launch |

## PRD §29 edge cases

| Edge case | Where |
| --- | --- |
| Service changes during incomplete configuration | Review flags it (CFG-007); submission re-prices the live Service and refuses if the price or terms changed (`client-journey.spec.ts`, `reviewed.test.ts`) |
| Service becoming unavailable before submission | `edge_cases.test.sql`, `policies.test.ts` |
| Price changing before submission | `client-journey.spec.ts`, `reviewed.test.ts` |
| Creative becoming unavailable | `edge_cases.test.sql`, `requests.test.sql` |
| Subscription expiration with open Requests | `edge_cases.test.sql`, `subscription_renewals.test.sql` |
| Payment method removal | `keep_payment_method.test.sql`, `request_payment_methods.test.sql` |
| Incorrect Client-declared amount | `payments_projects.test.sql`, `request-actions.test.ts` |
| Partial commitment payment | `request-processing.spec.ts`, `payments_projects.test.sql` |
| Duplicate submission attempts | `requests.test.sql` (same key returns the same Request) |
| File upload failure and retry | `file_scanning.test.sql`, `private_files.test.sql`, `file-questions.test.ts` |
| Verification failure without losing Guest progress | `client-journey.spec.ts`, `phone_verification.test.sql`, `guest_drafts.test.sql` |
| Username and Service slug changes | `moved-links.spec.ts`, `service_link_redirects.test.sql`, `identity.test.sql` |
| Account suspension | `admin_actions.test.sql`, `edge_cases.test.sql`, `requests.test.sql` |
| Session expiry during editing | Not automated: drafts and the Builder's working copy save as you go, and sign-in returns to the page |
| Capacity downgrade without prior selection | `subscription_renewals.test.sql`, `capacity.test.ts` |
| Published Service invalid after removed dependencies | `keep_payment_method.test.sql`, `pricing.test.ts`, `services.test.sql` |
