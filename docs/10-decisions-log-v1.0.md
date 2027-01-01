# Phase 10: Decisions Log

**Document:** 10-decisions-log-v1.0.md  
**Status:** Approved  
**Version:** 1.0  
**Date:** 10 November 2026  
**Source of truth:** Phases 01–09  
**Purpose:** Record rulings on contradictions and gaps found during the pre-implementation review of documents 01–09.

---

## 1. How to Use This Document

This log resolves contradictions between upstream documents and fills gaps that blocked implementation.

Where an entry here conflicts with an earlier document, **this log wins** for the specific rule it records. Earlier documents carry a revision notice pointing here. Everything not covered here remains as written in documents 01–09.

New rulings are appended as new entries (D-xxx) with a date. Existing entries are never silently edited; superseding entries reference the entry they replace.

---

## 2. Contradiction Rulings

### D-001 Subscription capacity model and pricing (supersedes Phase 01 §21.2, PRD SUB-001, and the capacity tables in Phases 03–06 and 09)

The 1–10 published-Service capacity model from Phase 03 is authoritative. The four named plans in Phase 01 and the PRD are retired.

Revised pricing (approved 10 November 2026):

| Published-Service Limit | Nigeria (NGN/month) | International (USD/month) |
|---:|---:|---:|
| 1 | ₦0 | $0 |
| 2 | ₦2,000 | $2 |
| 3 | ₦4,000 | $4 |
| 4 | ₦6,000 | $6 |
| 5 | ₦5,000 | $5 |
| 6 | ₦7,000 | $7 |
| 7 | ₦9,000 | $9 |
| 8 | ₦11,000 | $11 |
| 9 | ₦13,000 | $13 |
| 10 | ₦12,000 | $12 |

Pricing logic:

```text
1 Service      Free
2–4 Services   Free + ₦2,000 / $2 per additional Service
5 Services     Discounted 5-Service price (₦5,000 / $5)
6–9 Services   5-Service price + ₦2,000 / $2 per additional Service
10 Services    Discounted 10-Service price (₦12,000 / $12)
```

Two intentional discount points exist and must not be corrected or flattened:

- **5 Services costs less than 4 Services** (₦5,000 / $5 vs ₦6,000 / $6).
- **10 Services costs less than 9 Services** (₦12,000 / $12 vs ₦13,000 / $13).

NGN prices mirror USD at ₦1,000 per $1 as fixed plan prices. They are not FX conversions.

UI copy consequences:

- The Ten-Service Offer in Brand Guidelines §23 uses: 9 Services ~~₦13,000/month~~, 10 Services **₦12,000/month**, "Get one more Service and save ₦1,000 each month."
- An equivalent Five-Service Offer may say: 4 Services ~~₦6,000/month~~, 5 Services **₦5,000/month**, "Get one more Service and save ₦1,000 each month."
- The capacity selector should make both discount points visible so a Creative choosing 4 or 9 understands the cheaper higher option.

### D-002 Final terms acceptance

If the terms snapshot is identical to the one acknowledged at Request submission, and no accepted CommercialProposal changed scope or price, the submission acknowledgement counts as final terms acceptance. It is recorded as a `TermsAcceptance` at submission time.

Any accepted CommercialProposal, or any material change to the terms, requires an explicit final terms acceptance step before Ready to Start.

This reconciles PRD TRM-003 with Phase 06 §40 and CLAUDE.md.

### D-003 Platform Disabled is a moderation overlay

Follow Phase 03 §14: Platform Disabled is a `moderationStatus` (`NORMAL` / `PLATFORM_DISABLED`) orthogonal to the Service lifecycle, not a lifecycle state. PRD SRV-003 is amended accordingly.

---

## 3. Gap Rulings

### D-004 Product name (B1)

The product is **Modgeto**. See `09-modgeto-brand-guidelines-v1.0.md`. Public URLs use `modgeto.com/username` and `modgeto.com/username/service-slug`. `platform.com` in earlier documents means `modgeto.com`.

### D-005 Unpublish target state (B2)

Unpublishing returns a Service to `DRAFT`. This frees the published slot and preserves history. The Service slug remains reserved within the Creative profile.

### D-006 Awaiting terms status (B3)

Add an explicit Request status `AWAITING_TERMS`. It sits between `ACCEPTED` and the commitment/ready path when D-002 requires explicit final acceptance. It maps to **Awaiting Client** for the Creative and **Action Required** for the Client.

### D-007 Client-response statuses collapsed (B4)

`CHANGES_REQUESTED` and `AWAITING_CLIENT_RESPONSE` are collapsed into one status: `AWAITING_CLIENT`. The reason is stored as a sub-type:

```text
CHANGES_PROPOSED
QUOTE_PROPOSED
CLARIFICATION_REQUESTED
```

Revised Request status set:

```text
SUBMITTED
AWAITING_CLIENT
ACCEPTED
AWAITING_TERMS
AWAITING_COMMITMENT
AWAITING_PAYMENT_CONFIRMATION
PARTIALLY_CONFIRMED
READY_TO_START
CONVERTED_TO_PROJECT
DECLINED
WITHDRAWN
EXPIRED (reserved; see D-017)
```

### D-008 Request Changes mechanism (B5)

Any change to scope, price, timeline, or commitment is a `CommercialProposal`. A note-only clarification with no commercial change is a `RequestResponse`. "Request Changes" in the UI always produces a CommercialProposal with a required Creative note.

### D-009 Post-submission Client edits (B6)

The Client cannot edit submitted configuration or Brief answers. The submitted snapshot is immutable. The Client may attach files to clarification notes (`RequestResponse` attachments) using private assets.

### D-010 Delivery modifier (B7)

A delivery modifier is either a fixed amount or a percentage. A percentage applies to the subtotal before delivery (base or package + quantities + add-ons + paid options).

### D-011 Discounts and additional charges (B8)

- **Additional charges** (for example VAT) may be configured at Service level, are shown to the Client in the live price, and are also available in proposals.
- **Discounts** are applied by the Creative in CommercialProposals only. No public discounts, coupons, or campaigns in V1.

### D-012 Rounding (B9)

All money uses integer minor units. Percentage results (percentage delivery modifiers, percentage discounts, percentage charges, commitment) round half-up to the nearest minor unit at the line where the percentage is applied. Commitment is calculated from the Final Project Total.

### D-013 Supported Service currencies (B10)

V1 Service currencies: **NGN, USD, GBP, EUR**.

### D-014 Subscription market (B11)

The subscription market (Nigeria/NGN or International/USD) is determined by the Creative's billing country, chosen once at first upgrade. Changing it later requires Admin support.

### D-015 Upgrade, downgrade, and past due (B12)

- **Upgrade:** takes effect immediately at the full new monthly price and starts a new billing cycle. No proration.
- **Downgrade:** scheduled for the end of the current billing period (`scheduledServiceLimit`).
- **Past due:** 7-day grace period. If unresolved, the subscription becomes `EXPIRED` and capacity reverts to 1.

### D-016 Free Service fallback (B13)

If the Creative has not designated a free Service when capacity falls to 1, the earliest-published Service that is still eligible keeps the free slot. All other excess Services become `SUBSCRIPTION_INACTIVE`. The same deterministic rule (most recently published become inactive first) applies to any downgrade where the Creative has not chosen.

### D-017 Should-Have scope for V1 (B14)

In V1:

- Service duplication
- Duplicate Brief Question
- Duplicate Brief Section
- Quote validity date (an expired quote cannot be accepted until renewed)

Deferred (not V1):

- Testimonials
- Creative-owned Brief templates
- Platform starter Brief templates
- Request expiry (`EXPIRED` status reserved but not driven by an automatic timer)
- Basic Creative dashboard metrics
- Accent colour and page personalisation (already excluded by Phase 08 §18)

### D-018 File limits (B15)

- Maximum 25 MB per file.
- Maximum 10 files per multiple-file question.
- Allowlist: images (JPEG, PNG, WebP, GIF, SVG for Creative-owned public assets only), PDF, office documents (DOC/DOCX, XLS/XLSX, PPT/PPTX), plain text, and ZIP.
- Private files are scanned before being served. A file awaiting scan is shown as processing and cannot be downloaded.

### D-019 Admin assignment (B16)

Admins are recorded in a server-managed `admin_users` table. There is no self-service or UI path to become an Admin.

---

## 4. Technical Rulings

### D-020 Versions and tooling (C1)

- Next.js 16 (App Router)
- React 19
- TypeScript (strict)
- Tailwind CSS v4, with tokens defined in CSS through `@theme`
- Latest shadcn/ui (Tailwind v4 compatible)
- Lucide
- pnpm

### D-021 Route structure and reserved usernames (C2)

Usernames live at the root (`modgeto.com/charles`). Application areas use reserved prefixes:

```text
/app/...     Creative and Client workspaces
/admin/...   Admin workspace
/auth/...    Authentication and verification
/dev/...     Protected component showcase
/api/...     Route handlers and webhooks
```

These words, and a maintained blocklist of platform, legal, and common system names (including `modgeto`, `www`, `help`, `support`, `settings`, `pricing`, `about`, `terms`, `privacy`, `blog`, `login`, `signup`), cannot be registered as usernames.

### D-022 Build strategy (C3)

Build the UI first against typed mock fixtures that match the Phase 03 domain types. Build the pure pricing engine and the Request, Service, Proposal, Project, and Subscription state machines on day one with unit tests, because the UI depends on them. Supabase and integrations follow once the UI and domain logic are stable.

### D-023 Data and forms (C4)

- Server Actions for mutations
- React Hook Form + Zod for forms and validation
- Money as integer minor units: `BIGINT` in PostgreSQL, a small `Money` utility in TypeScript (no floating-point arithmetic)
- Vitest for pricing, state-machine, and domain-rule tests

### D-024 Guest persistence (C5)

Guests use Supabase anonymous sign-in so drafts and uploads are stored server-side from the start.

- **Sign-up:** the anonymous user is converted to a permanent user, keeping the same user ID and data.
- **Sign-in to an existing account:** a merge step moves the draft configuration and uploads to the existing account.

_Sign-up amended by D-054: drafts move to the new account instead of the Guest keeping its ID._

### D-025 Analytics (C6)

V1 records analytics in a Postgres `analytics_events` table. A third-party analytics vendor may be added later. Private Brief content must never be written to analytics.

### D-026 Screen implementation order (approved 10 November 2026)

Extends CLAUDE.md §20 step 12 with the Phase 06 screens it did not place. Screens are built on fixtures in this order:

```text
1.  Creative Public Profile
2.  Service Detail (+ Service Unavailable)
3.  Client Configuration
4.  Client Brief
5.  Authentication screens + Client Identification
6.  Review and Submit (+ Request Submitted)
7.  Creative Onboarding
8.  Creative Dashboard
9.  Services
10. Service Builder
11. Public Profile Management + Settings (incl. Payment Methods)
12. Creative Requests list + Creative Request Detail
13. Client Home + Client Requests list + Client Request Detail
14. Notification Centre
15. Subscription
16. Projects
17. Client Account
18. Admin
```

---

## 5. Implementation-Planning Rulings

Approved 10 November 2026. Governing principle for D-027 to D-030: **Request status describes the commercial position. Who owes a reply is derived from RequestResponses, not stored as a status.**

### D-027 Clarification loops (resolves roadmap Q1)

- **Creative asks for clarification:** Request becomes `AWAITING_CLIENT` with sub-type `CLARIFICATION_REQUESTED`.
- **Client answers it:** the Request returns to `SUBMITTED`. The Client sees "Awaiting Creative". The Creative sees the label "Client responded" while the latest RequestResponse is the Client's and has no reply. The Request stays in the Creative **New** grouping and drives the dashboard "Client Responses" attention item.
- **Client asks a question about a pending proposal:** no status change. The Request stays `AWAITING_CLIENT` (`QUOTE_PROPOSED` / `CHANGES_PROPOSED`) and the proposal stays `PROPOSED` and can still be accepted or rejected. A derived "awaiting reply" indicator shows "Client asked a question" to the Creative and "Waiting for the Creative's reply" to the Client.
- **The Creative replies** with a note (no status change) or issues a new proposal (supersedes the previous one, D-008).

### D-028 Payment status derivation and unreceived payments (resolves roadmap Q2)

Payment-stage status is derived from payment records, in this precedence:

```text
confirmed total >= required commitment → READY_TO_START (or AWAITING_TERMS if final terms are outstanding)
any declaration with resolution PENDING → AWAITING_PAYMENT_CONFIRMATION
confirmed total > 0                     → PARTIALLY_CONFIRMED
otherwise                               → AWAITING_COMMITMENT
```

- A new declaration after partial confirmation moves the Request to `AWAITING_PAYMENT_CONFIRMATION`. The confirmed amount remains in the payment summary.
- `ProjectPaymentDeclaration` gains `resolution`: `PENDING` → `CONFIRMED` | `NOT_RECEIVED`.
- A `ProjectPaymentConfirmation` amount must be greater than zero. It records the amount actually received, which may differ from the declared amount.
- **Not received** is an explicit Creative action on a declaration with a required note. Copy must not be accusatory (Brand Guidelines §12.4), for example "[Creative] hasn't received this payment yet."
- The Creative may record a confirmation without a declaration (`declarationId` is already optional).
- Adds a notification to PRD NOT-002: **Payment not received yet**. Client: In-app + Email. Creative: Confirmation.

### D-029 Percentage additional charges (resolves roadmap Q3)

Percentage additional charges apply to the subtotal **after** discount. Each charge is calculated on the same post-discount base (charges do not compound) and rounds half-up on its own line (D-012). Commitment is calculated from the Final Project Total including charges.

### D-030 Changes affecting a Ready-to-Start Request (resolves roadmap Q4)

Ready to Start is derived and recalculated after every relevant write, and revalidated inside the Start Project transaction.

- **Payment correction:** confirmations are immutable. The Creative records a reversing adjustment with a required reason, which is audited. Allowed only before Project Start. If the confirmed total falls below the commitment, the derived status falls back per D-028.
- **Creative becomes Unavailable, or the Service is unpublished or becomes Subscription Inactive:** no effect on existing Requests. Start Project remains available.
- **Either party suspended:** status is unchanged. Start Project is blocked while the suspension lasts.
- **Service becomes Platform Disabled:** existing Requests continue. Moderation blocks only new Requests. An Admin who needs to stop an engagement suspends the user.
- **New proposal after Ready to Start:** allowed before Project Start. The Request moves to `AWAITING_CLIENT`. On acceptance, D-002 requires a new final terms acceptance and the commitment is recalculated. Previously confirmed payments still count.

### D-031 Desktop navigation and UI style direction (supersedes the Creative and Client desktop shells in Phase 04 §7, Phase 06 §11, and Phase 07 §19)

Approved 10 November 2026.

**Navigation by shell:**

| Shell | Desktop (≥1024px) | Tablet (768–1023px) | Mobile (<768px) |
|---|---|---|---|
| Creative | Top pill navigation bar | Bottom navigation + More sheet | Bottom navigation + More sheet (unchanged) |
| Client | Top pill navigation bar | Top pill bar (3 items fit) | Bottom navigation (unchanged) |
| Admin | Sidebar (unchanged) | Sidebar collapses to a drawer | Drawer / stacked lists |

- The top bar is a `neutral-900` segmented pill container. The active item is a white pill (or an Indigo pill), and the active state is also shown by weight and `aria-current`, never colour alone.
- Pages that need sub-navigation add a **section sidebar** beside the content: Requests (groupings with counts), Service Builder (sections with completion states), Settings, and Account.
- Utilities sit top right as round icon buttons with accessible names: notifications and the account/workspace menu.

**Adopted UI style (reference: FacilityFlow and PlanIQ dashboards):** light `background` canvas with white, mostly borderless cards; generous spacing; large light-weight Inter numerals for attention counts and prices; greeting header on the Creative Dashboard; clean tables with search, filters, status pills and pagination on desktop, stacked cards on mobile.

**Explicitly not adopted:** charts, trends, analytics totals (D-017), progress bars, task boards, calendars, meetings, team workload, AI assistant (V2 or out of scope), non-token accent colours, and gradients in the application.

### D-032 Card radius (amends Phase 08 §12 recommended usage)

Approved 10 November 2026. No new radius values are added.

| Element | Radius |
|---|---:|
| Dashboard cards, public Service and work cards, attention cards | 16px (XL) |
| Dense operational cards, table containers, panels | 12px (Large) |
| Inputs, buttons, selection cards | 8px (Medium) |
| Small controls, chips inside cards | 6px (Small) |
| Status badges, nav pills, round icon buttons | Full |

### D-033 Prelaunch landing page (approved 10 November 2026)

A temporary prelaunch landing page is served at `/` to give Modgeto a legitimate online presence (including Paystack merchant review). It is a single page, not the full marketing site.

- It may offer **light and dark themes** (system default plus a toggle). The dark theme is scoped to marketing pages only. The product application (`/app`, `/admin`, `/auth`, storefronts) remains light only per CLAUDE.md §9.
- Decorative use of the brand gradient and motion is allowed on this page (Phase 08 §8 permits public decorative artwork). All motion respects `prefers-reduced-motion`.
- Copy follows the Brand Guidelines. No waitlist, sign-up, or pricing claims beyond what is approved.

### D-034 shadcn/ui primitive library and theming (10 November 2026)

- shadcn/ui is initialised with **Base UI** (`@base-ui/react`, style `base-nova`), shadcn's current default. Radix and React Aria were the alternatives; revisit only if a required primitive is missing or fails accessibility testing.
- shadcn variable names (`card`, `muted`, `accent`, `destructive`, `input`, `ring`, `popover`, `sidebar`) map onto the Phase 08 semantic tokens. shadcn's default neutral palette, chart colours (D-017 defers metrics) and `.dark` block are not used.
- `--secondary` stays Electric Cyan as Phase 08 §5 defines. shadcn's `secondary` button variant is restyled in Phase 4 to the Phase 08 §7 secondary button (white, neutral border), not a cyan fill.
- The radius scale stays 6/8/12/16px (D-032) rather than shadcn's calculated scale. Inter remains the only typeface.

### D-035 Request status after a proposal is rejected (approved 12 November 2026)

Follows the D-027 principle (status shows the commercial position).

- **No earlier agreement:** the Request returns to `SUBMITTED`. It is the Creative's turn to revise the proposal or decline.
- **An earlier agreement exists** (a proposal sent after agreement, D-030): the earlier agreement still stands and the status is re-derived from it (terms, commitment, Ready to Start).
- The rejected proposal is recorded as `REJECTED` and stays in the proposal history.

### D-036 "Valid scope" for publishing (approved 12 November 2026)

PRD SRV-004 requires a valid scope. A Service's scope is valid when it lists **at least one deliverable**. Custom Quote Services are exempt, because their scope is set in the Creative's proposal.

### D-037 Accessible text and control colours (approved 13 November 2026)

Phase 08 §4–5 semantic colours fail WCAG 2.2 AA (4.5:1) as small text on their own subtle backgrounds: Success 3.15:1 and Warning 3.07:1. Badges, banners and inline messages therefore use a darker text step from the same hue. The background, border and icon colours are unchanged.

| Token | Value | Contrast on its subtle background |
|---|---|---:|
| `--success-text` | #15803D | 4.79:1 |
| `--warning-text` | #B45309 | 4.84:1 |
| `--danger-text` | #B91C1C | 5.91:1 |
| `--info-text` | #1D4ED8 | 6.16:1 |

Unselected checkbox, radio and switch boundaries use Muted Text (#64748B, 4.76:1 on white), so the control itself meets the 3:1 non-text contrast requirement (SC 1.4.11).

Text fields, selects and number fields use a new `--border-control` (#7C8AA0: 3.5:1 on white, 3.35:1 on Background) instead of Strong Border (#CBD5E1, 1.48:1). Phase 08 §12–13 asked for Strong Border on inputs, but at 1.48:1 the field boundary fails SC 1.4.11. Strong Border stays for decorative and structural borders, and for secondary buttons, whose text identifies them. Modal backdrops use `--overlay` (Slate 900 at 40%).

### D-038 Marking required and optional fields (approved 13 November 2026)

Most V1 form fields are required, so only optional fields are marked visibly, with "Optional" beside the label. Required fields carry `aria-required` and are not marked with an asterisk. This applies to Brief questions too: a question the Creative marks optional shows "Optional" (doc 01, Required and Optional fields).

### D-039 Workspace routes (implementation ruling, 13 November 2026)

Refines D-021, which places both workspaces under `/app` without separating them. A person can hold both roles and see the same Request from either side, so each workspace gets its own prefix:

```text
/app                 opens the Creative workspace if the user has one, otherwise the Client workspace
/app/creative/...    Dashboard, requests, services, projects, profile, subscription, settings, notifications
/app/client/...      Home, requests, projects, account, notifications
/app/onboarding      Become a Creative
```

Storefront configuration lives under the Service link: `/[username]/[serviceSlug]/configure`, `/brief`, `/review` and `/submitted`.

### D-040 Unfinished product areas stay private until launch (implementation ruling, 13 November 2026)

Until the product launches, `/app`, `/admin`, `/auth`, the `/[username]` storefronts and `/dev` return Not Found in production builds unless `ENABLE_DEV_ROUTES=true`. Development servers always serve them. The prelaunch landing page (D-033) stays public. Removing this gate is a launch task (Phase 15).

### D-041 Phone and email verification limits (approved 19 November 2026)

AUTH-004 requires OTP expiry, attempt limits, a resend cooldown and rate limiting, but sets no values. V1 uses:

| Setting | Value |
|---|---|
| Code length | 6 digits |
| Code expiry | 10 minutes |
| Wrong attempts per code | 5, then a new code is needed |
| Resend cooldown | 60 seconds |
| Email verification and password-reset links | Single use, expire after 24 hours |

Rate limits per phone number and per IP are set in Phase 9 alongside the Termii integration. Password reset replies the same way whether or not the email has an account, so it can't be used to discover accounts.

### D-042 Editing a live Service (approved 20 November 2026)

SRV-002 asks for autosave, and SRV-007 lets a Creative edit a Published Service with changes affecting only future Requests. Neither says what Clients see while an edit is half done. Autosaving straight to a live Service could briefly publish an invalid one (for example, with every deliverable removed).

Rule:

- **Drafts** autosave directly.
- **Live Services** (Published, Unavailable or Subscription Inactive): edits autosave as **unpublished changes**. Clients keep seeing the live version until the Creative chooses **Publish changes**, which runs the same publish checks (SRV-004). **Discard changes** returns to the live version.
- Publishing changed Terms creates a new terms version (TRM, CLAUDE.md §4). Submitted Requests keep their snapshot (SRV-008).

### D-043 Notification email preferences (approved 20 November 2026, resolves roadmap Q15)

PRD NOT-002 lists the events that notify users In-app + Email but specifies no preference controls. Users get a switch per event for **email**. **In-app** notifications are always on and cannot be turned off, so nothing that moves a Request or Project is missed. Email defaults to on. SMS is never used for routine notifications (CLAUDE.md §7). Turning an email off never blocks or reverses the business action.

### D-044 Accepted fixture-phase risks (approved 20 November 2026)

Two findings from the 7.13 quality review are accepted until the stated expiry. Neither may reach production data.

| Risk | Severity | Why accepted | Controls meanwhile | Expires |
|---|---|---|---|---|
| The Client Request page receives the Creative's payment methods before the payment stage and hides them until then (PAY-003). Request commands run in the browser. | Medium now; High once real data exists | Fixture data only. The server can't see progress made in the browser, so the clickable flow needs the data up front. | `/app` is served in production only when `ENABLE_DEV_ROUTES=true` (D-040). Fixture data only. Phase 8 security gates in the roadmap, with an authorization test. | Phase 8e-2, before any real Creative or Client data (restated 21 December 2026: the fix needs sign-in, so it lands in 8e-2 after Phase 9) |
| `minimatch` advisories via `shadcn` → `ts-morph`: denial of service (GHSA-g3hv-75wg-m249) and `minimatch.escape()` matching more or less than the literal input (GHSA-c859-jr93-m5j4, added 3 December 2026). | Moderate | Reached only by the `shadcn` CLI's code-generation tooling, not runtime code. Overriding it risks breaking the CLI. | Re-checked by `pnpm audit` at each quality review. | When `shadcn` ships a patched `ts-morph`, or Phase 14 |
| `glob` advisories via `@sentry/nextjs` → `@sentry/bundler-plugins`: an ignore pattern built from an unescaped folder name can leak children (GHSA-ph72-6qx5-m2gq, Moderate) and a bypass of `childrenIgnored()` (GHSA-w4g8-mp59-hhc3, Low). Added 1 January 2027, owner approved. | Moderate | Reached only by Sentry's build plugin when the site is built, on file patterns set in our own config, never by runtime code. No fix is available: the patched versions are `glob` 15, and Sentry's plugin (11.30.0, the latest) still requires `glob` 14, so forcing 15 could break stack-trace uploads. | Re-checked by `pnpm audit` at each quality review. | When Sentry ships a plugin on a patched `glob`, or at launch (`docs/runbooks/launch.md`), whichever is first |

Resolved, not accepted: `cross-spawn` command injection on Windows (GHSA-ghv9-86vm-4v8m, Critical), reached through the `shadcn` CLI. Fixed on 3 December 2026 by refreshing the lockfile to 7.1.2, inside the range `execa` declares.

### D-045 Admin Platform Settings in V1 (approved 3 December 2026, resolves roadmap Q11)

docs/04 §25 lists Platform Settings in the Admin workspace but no document defines its contents. In V1 it is a **read-only** page showing platform rules that are already set elsewhere: phone OTP limits (AUTH-004), the 7-day past-due grace period (D-015), the billing markets (D-014), whether preview routes are served (D-040), and links to Capacity Pricing and Categories, which have their own managed pages. It has no switches and no editable values, so no rule is invented here. Any editable platform setting needs its own decision first.

### D-046 Admin Capacity Pricing is read-only in V1 (approved 4 December 2026)

docs/05 §31 and docs/06 §79 describe an Admin flow for scheduling future capacity prices with an effective date. CLAUDE.md §4 and D-001 require prices to match the approved table exactly, and the pricing engine uses that table. In V1 the Admin Capacity Pricing page is **read-only**: it shows the D-001 prices for both markets (1 to 10 Services), marks the two intended discount points (5 Services costs less than 4, and 10 costs less than 9), and lists the effective-dated price records. It has no editing. A price change is a product decision recorded in this log first. It then ships as new effective-dated records that never rewrite past billing events. D-045's link to Capacity Pricing points to this read-only page. Scheduling future prices from the Admin workspace needs its own decision.

### D-047 Username change redirects (approved 4 December 2026, resolves roadmap Q9)

PROF-003 says old links keep redirecting after a username change "for a defined retention period". When a Creative changes their username, the old username redirects to the new one for **12 months** from the change, and nobody else can claim it during that time. After 12 months it is released: it stops redirecting and becomes available again, subject to the normal username rules and the reserved list (D-021). The redirect covers the profile and every Service path under it. Redirects are temporary (307), because browsers cache permanent redirects indefinitely and the username can be claimed by someone else once it is released.

### D-048 Request writes go through server-only database functions (approved 10 December 2026)

Submitting a Request, proposals, agreement, terms acceptance, clarification notes, payment records, Start Project and Close Project each change several tables at once, and Supabase's API cannot group separate writes into one transaction. Each action is therefore a PostgreSQL function that runs as one transaction. Only the server (service role) may call them. A Server Action first checks the person and builds prices and snapshots with the tested domain code (`src/lib/domain`), then calls the function. The function re-checks the essentials itself: that the actor is the right participant with an active account, that the Request is in a status that allows the action, amounts and currency, idempotency, and one Project per Request. Signed-in people read their own Requests through row level security but never write these tables directly, so no price or snapshot can be forged through the API.

### D-049 Draft configuration storage (approved 10 December 2026)

docs/03 §03Q suggests six draft tables. A Client's unsubmitted configuration is instead **one row per Client and Service**, holding the selection and Brief answers as two JSON documents in the domain shapes (`Selection`, `Answers`). Drafts change on every autosave and are fully re-validated by the pricing and Brief rules at submission, so splitting them into tables adds no protection. Brief file uploads are linked to drafts when asset storage arrives. Guests own their drafts through anonymous sign-in (D-024).

### D-050 Declared payments are answered before Start Project (approved 10 December 2026)

docs/03 §50 does not say what happens to a payment the Client declared but the Creative has not yet answered when the Request becomes Ready to Start. This happens when the Client declares twice and confirming the first payment covers the commitment. **Start Project is blocked until every declared payment is answered.** While the Request is Ready to Start, the Creative may still confirm the amount actually received for a waiting declaration (which records the extra amount) or mark it not received with a note. A new confirmation that answers no declaration is not allowed once the Request is Ready to Start. No Client payment claim is left unanswered on a Project. The Creative Request page shows "Declared payments answered" on the readiness checklist and offers Confirm Amount Received instead of Start Project until then. This is enforced in the domain (`transitionRequest`) and in the database (`start_project`, `confirm_payment`).

### D-051 Past due recovers at the same capacity (approved 21 December 2026)

docs/03 §76 says a past-due subscription either recovers to `ACTIVE` or expires, but not what paying while past due does to capacity and the billing period. **Paying while past due is a recovery: it pays the overdue month at the current capacity, and the period runs from the missed renewal date.** A different capacity cannot be chosen until the payment is recovered; the Subscription screen says so. Every subscription status change on the screen goes through the domain rules (`applySubscriptionEvent`, `scheduleDowngrade`), so the screen cannot reach a state the rules refuse.

### D-052 Phase 9 sign-in rulings (approved 21 December 2026)

- **Three parts.** 9a: email and password sign-up and sign-in, email verification, forgot and reset password, sign-out, route protection and returning to the interrupted page. 9b: Termii phone codes. 9c: Guest anonymous sign-in and draft merge (D-024). 8e-2 follows.
- **Real sign-in only with Supabase.** With `DATA_SOURCE=supabase`, sign-in is real and `/app` and `/admin` need an account: the proxy sends signed-out visitors to sign in, and the server checks the session again before showing anything. Sample-data mode keeps the simulated sign-in, so the app still demos without a database.
- **No demo passwords.** Seeded accounts have no passwords. Local testing uses new sign-ups, with emails read from the local mailbox.
- **Emailed links** go through `/auth/confirm`, which checks the link on the server, so it works in any browser, once, within 24 hours (D-041). A password reset signs the account out everywhere.
- **Phone until 9b.** The phone step stays simulated in both modes. The number given at sign-up is kept with the account as unconfirmed and is saved to the profile only after its code is checked.
- **Account deletion (Q10)** no longer blocks Phase 9. It must be decided before launch (Phase 14).

### D-053 Phone verification codes (approved 22 December 2026)

AUTH-004 and D-041 set the code rules; D-041 left the send limits to Phase 9. V1 uses:

- **Delivery.** Codes go through Termii, by voice call or by text, chosen by a setting. V1 starts with **voice calls** (Termii Voice Token, ₦5.9 per code), which Termii allows without a CAC certificate; texts need CAC registration and an approved Sender ID, and become the setting's other value when those are in place. By voice, Termii makes the 6-digit code, reads it out and checks it (Verify Token), and we keep only Termii's reference to it. By text, the server makes the code and the database keeps only its hash. Either way our database applies the D-041 expiry, tries and wait, and the limits below, before Termii is asked. On local runs, codes are printed in the terminal instead. Production with no delivery setting sends nothing.
- **Send limits.** Per phone number: 5 codes an hour and 10 a day. Per account: 10 a day. Per network address: 20 an hour. Failed sends count toward the limits but don't start the 60-second wait.
- **Activation.** An account becomes active when both its email and phone are verified (docs/05 §32). The number is saved to the profile only when its code is checked.
- **Phone first.** A signed-in person whose phone isn't verified is sent to Verify phone before using `/app` or `/admin`, then returned to where they were going. Sign-in does the same.
- **Wrong number.** Verify phone lets the person correct the number in place; a new code is sent and counts toward the limits.
- **Countries.** A setting lists the country calling codes we can reach (Nigeria, +234, for now). Other numbers are told up front at sign-up and on Verify phone, and the list grows without code changes.
- Issuing and checking codes is done only by the server's service role, so a signed-in person can't verify a phone without receiving its code.
- **Clean-up (approved 22 December 2026).** Phone-code records, which hold network addresses, are deleted 30 days after they are created. The scheduled deletion is built before launch (Phase 14).

### D-054 Guest drafts (approved 22 December 2026, amends D-024)

Supabase can make a Guest into a full account with the same user ID only in two steps: the email first, then a password after the email link is opened. Modgeto keeps its one-form sign-up instead.

- **Sign-up moves the drafts.** Sign-up creates a new account as usual, and the server moves the Guest's drafts to it at that moment, so they are there whichever browser opens the email link. The empty Guest is then removed. Drafts move at sign-up only into an account created moments ago whose email is unconfirmed, and replace nothing there, because Supabase answers a repeated sign-up for an unconfirmed email with the earlier account: someone else's email can never be used to plant a draft. Otherwise the Guest keeps its drafts until it signs in or opens the email link.
- **Email link moves the drafts.** Opening a sign-up or reset link as a Guest moves the Guest's drafts to that account, as sign-in does: the link proves the account is theirs.
- **Sign-in moves the drafts.** When a Guest signs in, their drafts move to the account. **A Guest draft replaces the account's draft for the same Service**, because it is the one they were just working on. Drafts for other Services are kept.
- **When a Guest starts.** Browsing creates nothing. A Guest session starts on the visitor's first choice in Configure or the Brief, and each change is saved to the server a moment later.
- **Abuse.** The server starts Guest sessions, so Supabase sees the server's address for every visitor. The app therefore limits Guest starts to **30 an hour per network address** itself, and Supabase's own Guest limit is raised so it never applies to everyone at once. Before launch (Phase 14): Cloudflare Turnstile on Guest starts, and Guest accounts and their drafts deleted 30 days after last use, with the Guest start records.
- Moving drafts is done only by the server's service role, with both people taken from verified sessions. Guests can write nothing but their own drafts, for public Services. File uploads join drafts with file storage (Phase 10).
- Signing out removes draft copies from that browser, so the next person on a shared device never sees them. A change that couldn't be saved to the server is kept in the browser and sent again.

### D-055 Phase 8e-2 parts and billing before Paystack (approved 22 December 2026)

- **Five parts, following the work.** 8e-2a Creative onboarding, profile and settings; 8e-2b Services and the Service builder (save, publish, live edits, capacity); 8e-2c Requests and Projects (real Submit, every action as a checked Server Action, the payment-method gate); 8e-2d Client home, notifications, Client account and Subscription; 8e-2e Admin (`is_admin()` checked on every page and action). Each part has its own checks, quality review and commit, and is tested with real accounts made in the app.
- **Subscription before Paystack (Phase 12).** With real accounts the Subscription screen shows the Creative's real plan and capacity; upgrade, downgrade and cancel are turned off with a short note that billing opens soon. Sample-data mode keeps the full simulation.

### D-056 Service working copy (approved 22 December 2026, extends D-042)

- **One private working copy per Service.** The Service Builder autosaves every Service, Draft or live, to one private working copy that only its Creative can read. Clients and visitors never see it.
- **The Service tables hold only checked Services.** Content goes into the Service tables only when the Creative selects Publish or Publish changes. The server checks the publish rules the Builder shows, then writes the whole Service in one step and removes the working copy. A live Service stays exactly as published until then, and Discard removes the working copy.
- **Drafts.** A new Draft is created with the name "Untitled Service" and a placeholder link address. Once the Creative types a valid name and link address, the Draft takes them, so lists show the name and the address is held for that Draft. A link address another of their Services already uses is reported at Publish.
- Writing content, publishing and the other lifecycle actions are done only by the server's service role, with the Creative taken from the verified session. Saving the working copy, creating a Draft and reordering run as the Creative, so row level security applies.

### D-057 Submitting with real accounts, and Brief files before file storage (approved 23 December 2026)

- **8e-2c in two parts (owner's choice).** 8e-2c-1: real Submit, Request and Project reads for Creatives and Clients, the sample Requests in the local seed, and payment instructions only at the payment stage. 8e-2c-2: every Request, payment and Project action as a checked Server Action.
- **The server builds the Request.** Submit sends only the Client's choices and Brief answers. The server reloads the live Service and Creative, checks the Service takes Requests and the Client's email and phone are verified, prices the selection and builds every snapshot itself, then stores the Request in one step. Only answers to the Service's own Brief questions are kept. The same idempotency key always returns the same Request (CFG-006). Until Requests have names of their own, a Request is titled with the Service's name.
- **Brief files wait for file storage (owner's choice).** With real accounts, until Phase 10 brings Cloudflare R2, Brief file questions are optional and say "File uploads open soon. You can skip this question for now." File answers are left out of the submission. Phase 10 turns uploads back on with the questions' own Required setting. Sample-data mode keeps the simulated upload. *Superseded where storage is configured by D-061 (Phase 10b): uploads are real and the questions keep their own Required setting. The deferral still applies when file storage isn't configured.*
- **Payment instructions (PAY-003).** The database gives a Creative's payment instructions to the Client of a Request only while that stored Request is at the payment stage, and only for the active methods its Service offers.
- **Money in stored JSON.** Snapshots, proposal scope, discounts and charges keep amounts as {"$minor": "<digits>"}, never as JSON numbers.
- **Request actions (8e-2c-2).** Every Request, payment and Project action takes the person from the verified session, loads the stored Request as them and checks they are its Creative or Client, runs the domain rules, then calls the database function, which checks again. Proposal totals and commitments are computed on the server. A declared payment must use a method the Request's Service offers, the same ones the Client is shown; the database enforces it too.
- **Names across a Request.** Profiles stay private. A person can see only the names (never email or phone) of people they share a Request with: Creatives see their Clients' full names, Clients see their Creatives' display names, even after a Creative's profile stops being public. Admins see every name.

### D-058 Accounts, notifications and Subscription with real accounts (23 December 2026, follows D-043 and D-055)

- **Notifications are read from the database.** Each person sees only their own; opening one or choosing Mark all as read saves the read time on the server, and the header bells count stored unread notifications. Nothing creates notifications yet: Phase 11 adds them, with email, for each event.
- **Email switches are stored per person and per switch (D-043).** The switch ids are fixed in `features/notifications/email-events.ts`, and the server accepts no others. Creative and Client switches are kept apart, so someone who is both can set each separately. Phase 11 maps every domain event to one switch.
- **A Client's name and a Creative's free Service are saved on the server.** The free Service must be one of the Creative's own Services that counts toward capacity.
- **Subscription (D-055).** With real accounts the screen shows the stored plan and billing history. Capacity changes, cancelling and paying are turned off with a note that changing capacity opens soon; there is no server path that changes a subscription until Paystack (Phase 12).

### D-059 Admin with real accounts, and suspended accounts (approved 23 December 2026)

- **Every Admin page and action checks on the server.** Each Admin loader checks the viewer is an Admin itself, as well as the Admin layout. Admin reads go through the Admin's own session, so the database returns everyone's rows only to Admins. Suspend and restore, disable and restore a Service, and category changes are server-only database functions: they check `admin_users` again, apply the same rules as the domain model, and write the audit event in the same transaction. Categories are never deleted. Admins still get no participant actions (docs/05 §29).
- **Admins are protected (owner's choice).** An Admin can't suspend themselves or another Admin from the screens. Removing Admin access stays a server-side change (D-019), so one Admin can't lock out another.
- **A suspended account is read-only (owner's choice).** The person can still sign in and see their Requests, Projects and notifications, with a notice that the account is suspended and to contact Modgeto support. The reason stays private to Admins. Request, payment and Project actions are refused by the database; profile, payment method, Service and name changes are refused by the server with the same notice; publishing is also refused by the database. Reading notifications, email switches and changing the password stay available. A suspended Creative's storefront is hidden.

### D-060 Files on Cloudflare R2, part 1: public images (23 December 2026, follows D-018)

- **Three parts (owner's choice).** 10a: a Creative's public images (profile image, Service cover, work samples, Brief visual examples). 10b: private files (Brief uploads, clarification attachments, payment evidence) with time-limited downloads. 10c: virus scanning with our own ClamAV scanner (owner's choice; answers Q8). Clients have no profile image (PRD).
- **Uploads go straight to storage.** The server records the file (waiting for its check), then gives the browser a link valid for 10 minutes that accepts only the declared type and exact size. File bytes never pass through the app server. Up to 60 uploads per person per hour.
- **Nothing unchecked is public.** Every upload lands in the private bucket first. The server then checks the size, the type, and that the first bytes really are that image. A good image is copied to the public bucket and marked checked; anything else is blocked and deleted. The database lets a public image be used only once it is checked, only by its owner, and only for the purpose it was uploaded for.
- **Addresses come from the server.** A public image is stored as `images/<file id>`, so its address follows from the id and never shows the original filename. Saved Service copies keep only file ids; addresses sent by the browser are ignored.
- **SVG stays off for now.** D-018 allows SVG for a Creative's public images. SVG can carry scripts, so uploads accept JPG, PNG, WebP and GIF only until SVG can be cleaned safely. This narrows D-018 (owner confirmed).
- **Local storage is SeaweedFS (owner's choice).** MinIO no longer publishes a free Docker image, so `pnpm files:start` runs SeaweedFS (pinned version) with keys from `.env.local`. Production uses R2 through the same S3 API (`aws4fetch`, owner's choice).
- **R2 set-up before launch (manual).** Public bucket on its own custom domain (never the site's), with a response header rule adding `X-Content-Type-Options: nosniff`. CORS on the private bucket allowing PUT with `Content-Type` from the site's origin only. A lifecycle rule deleting `incoming/` after one day. An API token with Object Read & Write on the two buckets only. Check that R2 enforces the signed size.

### D-061 Files on Cloudflare R2, part 2: private files (23 December 2026, follows D-018, D-024 and D-060)

- **Private files.** Brief uploads, clarification attachments and proof of payment are stored in the private bucket as `files/<file id>`. Same two steps as public images: the server records the file, the browser uploads straight to storage with a link that accepts only the declared type and exact size, then the server checks the size, type and first bytes. A file that isn't what its name says is blocked and deleted, with the message "<name> isn't the kind of file its name says. Choose another." Accepted types: images, PDF, Word, Excel, PowerPoint, plain text and ZIP, up to 25 MB.
- **Processing until scanned (owner's choice: 10b then 10c).** A good file waits for the virus scan as Processing: it can be attached and submitted, and both people see its name and size with "Processing. It can be downloaded once it's been checked." Nobody can download it until the scanner (Phase 10c) marks it clean. Blocked files show as Not available.
- **Downloads are checked every time.** `/api/files/<id>` needs a signed-in session and reads the file record through that session, so only the owner, the Creative and Client of the Request it's attached to, and Admins can get it; anyone else gets Not found. A clean file redirects to a link that works for five minutes and always downloads (attachment, under its original name) rather than opening on the site; responses are private and never cached. The address is built by the server from the file id only.
- **Linking is checked by the database.** A file can be attached to a Request, reply or payment declaration only by the person who uploaded it, only for the purpose it was uploaded for, and never once blocked.
- **Clarification attachments are for Client replies only (owner's choice, D-009).** The Creative's questions stay text. Proof of payment is optional when declaring a payment.
- **Guests can upload Brief files (D-024), with tighter limits (owner's choice).** A Guest may upload only Brief files: up to 20 an hour, and all Guests on one network share 60 an hour. Signed-in people keep 60 an hour. When a Guest signs up or signs in, their files move to the account with their drafts.
- **Phase 10c must also:** repeat the type check before marking a file clean (a browser could skip the server's check after uploading), block records whose object never arrived, and delete private files not linked to anything after 7 days, counting files in a saved Draft as in use (owner's choice). *Done in D-062.*

### D-062 Files on Cloudflare R2, part 3: virus scanning (23 December 2026, follows D-018 and D-061)

- **Our own ClamAV scanner, run as a Vercel Daemon (owner's choice).** One container in the same Vercel project holds ClamAV and a small worker (`workers/scanner/`). It receives no traffic: it asks the database for private files waiting for their scan, checks each again (size, type and first bytes, with the same code the app uses), scans it with ClamAV, and records the result. Daemons are in public beta and run only for production deployments; locally, `pnpm scanner:start` runs the same image in Docker. One 2 GB instance: ClamAV reloads new signatures in place rather than holding two copies. Signatures are built into the image and refreshed 12 times a day.
- **Nothing unscanned is served.** If the scanner is down, files stay Processing; nothing is cleared without a scan. A file that can't be scanned after five tries is blocked.
- **Files that can't be fully checked are blocked (owner's choice).** Password-protected archives and documents, and files too large or deep to open completely, are blocked as uncheckable.
- **What is scanned is what is served.** A browser uploads a private file to `incoming/<id>`. After its checks the server copies it to `files/<id>`, which only the server writes, so a reused upload link can't swap the file after its scan. Only the first finish copies; the scanner waits until the copy is done. An upload that never arrives is blocked as missing after an hour.
- **Blocked files.** Their contents are deleted at once; the record stays so both people see the file isn't available. Only the uploader is told why: it didn't pass the virus check, it couldn't be checked (remove any password), or it didn't upload correctly. This shows on the Request and in the Brief, where a blocked file must be removed before submitting. The reason is not secret, so it isn't hidden from the other person's own database reads; the product shows it only to the uploader.
- **Unused files are removed after 7 days (owner's choice).** Once an hour the scanner removes private files more than 7 days old that aren't attached to a Request, reply or payment declaration and aren't in their owner's saved Draft.
- **Keeping the scanner current (owner's choice).** Dependabot opens weekly pull requests for the scanner's base image and npm lockfile; the base image stays on its moving tag so ClamAV and Node fixes also arrive with each production build. Nothing merges automatically.
- **Before launch (manual).** Set the daemon's region to the Supabase project's region (it starts as `iad1`). Check the Vercel plan's daemon quotas cover one always-on 2 GB instance. Watch the daemon's logs after the first production deployment.

### D-063 Notifications, queued emails, audit and analytics from domain events (23 December 2026, follows D-025 and D-043)

- **The database raises them, in the same transaction.** Triggers on the records each command already writes (Requests, proposals, agreements, responses, payment declarations and confirmations, Projects) create the other person's in-app notification, queue its email in `email_delivery_jobs`, and write the audit and analytics events. Nothing the app does can change a Request without them, and a failed notification or analytics write is logged and never undoes the change (CLAUDE.md §7). The audit event is part of the change (NFR-007): if it can't be written, the change fails.
- **Who is told.** Only the other person; the one who acted sees an on-screen confirmation. Ready to Start reaches both. The note sent with a proposal and the note sent when declining one belong to that notification, not a second one. Notification types and wording match the sample-data model (`features/notifications/model.ts`), so both data sources read the same.
- **Emails follow the person's switches (D-043).** A job is queued unless that switch is off; no switch row means on. Phase 11b sends them.
- **Gaps in NOT-002, decided by the owner.** A Creative's question or reply reaches the Client in-app and by email, under a new Client switch "A Creative asks a question or replies". Payment not received reaches the Client under the payment switch, now "A Creative confirms or queries a payment you made". A confirmation below the declared amount says how much of it was received.
- **Analytics (D-025).** Sign-up, email and phone verified, Creative profile created, Service created and published, Request submitted, proposal sent, scope and price agreed, final terms accepted, payment declared and confirmed, Ready to Start, Project started and completed. Ids, states and amounts only, never Brief content or messages. Profile and Service views and configuration or Brief started are deferred: they happen on public pages and need a rate-limited public write path. Subscription events come with Paystack (Phase 12).
- **Audit (NFR-007).** Request submitted, accepted, declined and withdrawn; changes and prices proposed, accepted and declined; responses; final terms accepted; payments declared, confirmed, not received and adjusted; Projects started and completed; Services published and unpublished (by the platform when a subscription lapses). Admin actions were already audited (D-059).
- **Sample data.** The local seed switches events off while it loads, so its history raises nothing Only a direct database login can do this; requests through the API always raise events.
- **Failures stay separate.** A notification that can't be written is logged and skipped; an email job that can't be queued keeps its in-app notification.

### D-064 Sending email with Brevo (23 December 2026, follows D-043 and D-063)

- **Sent right after the action, and by a schedule (owner's choice).** Each Request, payment and Project action sends the emails it queued once the person has their answer (Next.js `after()`). Every 5 minutes a Vercel Schedule (public beta) calls `/api/jobs/send-emails` to send retries and anything an action didn't get to. The database hands each job to one sender only, held for five minutes (longer than a batch can take), so the two never send the same email twice. A sender that reaches its time limit hands its untried jobs straight back.
- **The schedule route is public and checks a secret.** The Schedules docs show a private function target only as a standalone `api/` file and don't cover Next.js route handlers, so the route uses the documented path target with `CRON_SECRET`, compared in constant time; it must be at least 16 characters. The route only sends emails already due, so an extra call does no harm. Revisit when Vercel documents private schedule targets for Next.js.
- **Retries (owner's choice).** Up to 6 tries: after 1 minute, 5 minutes, 30 minutes, 2 hours and 6 hours, then the email is given up. A message Brevo will never take (Brevo answers 400) fails at once; key problems, rate limits and outages are retried. In-app notifications and the action itself are never affected.
- **Emails no longer wanted are skipped.** If the person turned that email off after it was queued, or the account is gone, it isn't sent. Emails go to the account's current address.
- **Templates in the code (owner's choice).** Plain HTML with a text version, in the Brand Guidelines §27 voice: the notification's title as the subject, "Hi {first name},", what happened, one action button, and "Modgeto" as the sign-off. Everything people typed is escaped, the subject stays on one line, and links go only to paths inside the app. Payment emails add that Modgeto doesn't collect Client Project payments.
- **Footer (owner's choice).** One line saying which email switch it came under, with a link to that workspace's Email settings. No one-click unsubscribe in V1.
- **Delivery settings.** `EMAIL_DELIVERY=brevo` sends through the Brevo API; locally `mailpit` delivers to the inbox `supabase start` runs, and `log` writes the job id only. Unset means `log` locally and nothing in production, so a site without Brevo set up leaves emails waiting rather than losing them.
- **Known limits (quality review).** Delivery is at least once: if a sender is stopped after Brevo accepts an email but before the result is saved, it goes again after the 5-minute hold. A job's last error keeps Brevo's message, which may name the address; email jobs are readable only by the server. A wrong or missing Brevo key is retried for about 9 hours and then those emails are given up; the in-app notifications are unaffected.
- **Before launch (manual).** In Vercel, set `EMAIL_DELIVERY=brevo`, `BREVO_API_KEY`, `CRON_SECRET` (random, 16+ characters) and `SITE_URL`. In Brevo, verify the sender address and authenticate the sending domain (SPF, DKIM, DMARC). The 5-minute schedule needs the Pro plan; on Hobby, change it to every 15 minutes. Configure Brevo as Supabase Auth's custom SMTP (already listed).

### D-065 Paying for capacity with Paystack (23 December 2026, follows D-014, D-015, D-051 and D-055)

- **Modgeto renews, Paystack charges (owner's choice).** A Creative pays the first time on Paystack's own card page; Paystack keeps the card, and Modgeto's schedule charges it again each month (Phase 12b) rather than using Paystack subscription plans. Checkout is card-only, because only a card can be charged again. Modgeto never sees card details; it keeps the brand, last four digits and expiry to show, and the reusable authorization in a table only the server can read.
- **Capacity changes only when Paystack confirms the payment to the server (owner's choice: webhook, or a server check on return).** Paystack's webhook is accepted only with a valid HMAC SHA-512 signature of the exact body. When the Creative comes back, the server asks Paystack's API what happened. Either path calls `complete_checkout`, which locks the checkout, applies it once, and refuses a different amount or currency (held as MISMATCH for support). The browser's return alone never changes anything (docs/06 §72).
- **What is paid for comes from the server.** The capacity, the reason (upgrade, renewal after expiry, recovering a past-due month at the same capacity, D-051) and the D-001 price are worked out from the stored subscription and checked again by `start_checkout`. A newer checkout replaces an unpaid one; if the older one is paid after all, it still counts. A Creative can start at most 10 payments an hour (quality review).
- **Paid upgrades start a new monthly period** from Paystack's payment time (D-015); recovery keeps the period it pays for. Confirmation brings back Services made inactive for lack of capacity, earliest published first, that fit and aren't disabled by an Admin.
- **Nigeria only for now (owner's choice).** International (US dollars) shows as opening soon until `SUBSCRIPTION_USD_ENABLED=true`, once Paystack takes US dollars for Modgeto (Tracked Risks).
- **Local testing (owner's choice).** `pnpm paystack:local` is a stand-in Paystack (start a payment, a card page with Pay and Decline, ask what happened, signed webhooks). The app sends a key anywhere but Paystack only if it is a test key.
- **Phase gate: no live key before 12b.** Renewals, past due and expiry arrive in Phase 12b. Until then a paid period would never end, so `PAYSTACK_SECRET_KEY` must not be set in production (and never a live key) until 12b is committed. Lowering capacity and cancelling stay "opens soon" with real accounts until then.
- **Before launch (manual).** In Paystack, set the webhook URL to `<SITE_URL>/api/paystack/webhook`; in Vercel set `PAYSTACK_SECRET_KEY` (after 12b) and leave `PAYSTACK_BASE_URL` empty.

### D-066 Renewals, past due, expiry and scheduled changes (23 December 2026, follows D-015, D-016, D-051 and D-065)

- **Monthly renewal.** An hourly Vercel Schedule calls `/api/jobs/billing` (with `CRON_SECRET`). When a paid month ends, the database first applies any scheduled lower capacity, then the server charges the saved card for the new month through Paystack's `charge_authorization`. The new month runs on from the renewal date. One automatic charge per subscription can be in flight; each has its own reference, and Paystack refuses a reference it has seen, so a month is never charged twice. A charge with no answer is checked with Paystack after 10 minutes, and one still unsettled after a day counts as declined (if Paystack confirms it later, it still applies).
- **Past due (owner's choice: retry on days 1, 3 and 6).** A declined charge, or no saved card, makes the subscription past due for 7 days, keeping its capacity (D-015). The card is tried again on days 1, 3 and 6; the Creative can Pay now at any time (D-051). While an automatic charge is in flight the Creative's own payment waits, and automatic tries wait while the Creative may be paying on Paystack. Unresolved after 7 days, it expires to 1 free Service.
- **Lower capacity and cancel (D-015).** The Creative schedules a lower capacity, or 1 to end paid capacity, from the end of the paid month, choosing which Services stay active (the free Service must be among them), and can undo it with Keep. At the period end their choice applies while still valid, otherwise D-016: the designated free Service, then the earliest published, keep their slots. Nothing is deleted; Requests and Projects carry on.
- **Suspended accounts aren't charged.** A gap in docs 01–09: if the account is suspended when the month ends, paid capacity ends at the period end instead of being renewed (the Creative can renew once restored). Recorded here as a ruling.
- **The saved card is deleted when paid capacity ends (owner's choice)**, by cancellation or expiry, with its brand and last four digits. Renewing later goes through Paystack's card page again.
- **Notifications (owner's choice), in-app and email under "Your subscription needs attention" (NOT-002):** payment didn't go through (with the amount and the date to pay by), a reminder 2 days before the grace period ends, paid capacity ended (expired or cancelled), and capacity lowered when that made Services inactive, naming them. A successful renewal sends nothing from Modgeto; Paystack sends its receipt.
- **The D-065 phase gate is lifted.** Paid capacity now ends when it should, so `PAYSTACK_SECRET_KEY` may be set in production (with the webhook URL in Paystack and `CRON_SECRET` in Vercel). The billing schedule runs hourly, which the Hobby plan allows.
- **Known limits (quality review).** Renewals use the price in force on the renewal date (SUB-008 keeps past billing records as they were). If a Creative pays a past-due month themselves and an older automatic charge for it is later confirmed by Paystack, both count and the paid period runs a month longer.

### D-067 Limits, scheduled deletion and a real Admin 404 (23 December 2026, follows D-046, D-053 and D-054)

**Context.** Phase 14 lists hardening left by earlier quality reviews: no limit on how fast Requests, messages or Service Drafts can be created; phone-code and rate-limit records (which hold network addresses) kept forever; `/admin` showing the not-found page with HTTP 200; notification links loose enough to allow `/\`. Phase 13 had one item left, capacity pricing changes.

**Rulings (owner-approved).**

- **Phase 13 closes without a pricing editor.** Capacity pricing stays read-only in V1 (D-046 stands): a price change is a ruling in this log, shipped as new effective-dated records by a migration.
- **Limits: 10 / 20 / 20.** A Client submits at most 10 Requests an hour. Each person sends at most 20 messages or proposals per Request an hour (questions, replies, proposals, proposal notes and decline notes together). A Creative creates at most 20 Services a day (Create Service and Duplicate). The database counts real rows, so the limits can't be dodged; submitting the same Request again (same idempotency key) returns the first one and isn't counted. Each refusal says what happened and when the person can go on; nothing is saved. Limits always apply to the app's requests; only the local seed skips them.
- **Scheduled deletion.** Phone-code records go 30 days after they are made (D-053); rate-limit records go after a day (no limit looks back further than a day). A daily Vercel Schedule at 03:30 UTC calls `/api/jobs/cleanup`, which needs `CRON_SECRET`.
- **Admin is a real 404.** For a signed-in person who isn't an Admin, the proxy answers `/admin` and everything under it with HTTP 404 before the page starts streaming. The Admin layout still checks on the server. Signed-out people are still sent to sign in.
- **Notification links** must start with a single `/` (not `//` or `/\`) and be at most 500 characters.

**Known limit (quality review).** A Client who has sent 20 messages on a Request in the last hour can still decline a proposal, but not with a note, until the hour passes.

### D-068 Turnstile on Guest starts and Guest clean-up (24 December 2026, completes D-054)

- **Turnstile before a Guest starts.** When a visitor without a session makes their first choice, the server asks for a Cloudflare Turnstile check, confirms the token with Cloudflare (with the visitor's address), and only then applies the 30-an-hour network limit and starts the Guest. Cloudflare's script loads only at that moment, never while browsing. The check is usually invisible; when Cloudflare wants a click, a small panel under the header shows its box, announced to screen readers, with Not now. If the check fails or is closed, no Guest starts and nothing is lost: the choices stay in the browser and are saved once the visitor signs up or signs in.
- **Without the keys (owner's choice).** Local runs and Preview start Guests unchecked. Production starts no Guests until `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` are set; visitors keep their choices in the browser until they sign in.
- **Guest clean-up.** A Guest not used for 30 days is deleted with its drafts, sessions and uploaded Brief files. Used means: started, signed in, session refreshed, draft saved or file uploaded. The schedule deletes the Guest's stored files first, then the Guest, after the database checks again that it is a Guest and still unused; a Guest whose files can't be deleted waits for the next run. Accounts are never touched.
- **Guest start records** (network addresses) go after a day, like rate-limit records: the limit looks back an hour.
- **The cleanup schedule runs hourly** (amends D-067's daily run), 100 Guests a run, so a busy day can't leave a backlog.
- **Before launch:** the Turnstile keys in Vercel, and Cloudflare named in the privacy notice.

### D-069 Account deletion (24 December 2026, resolves Q10 and AUTH-008)

**Rulings (owner-approved).**

- **Anonymise, keep shared history.** A deleted account becomes "Deleted account". Its email, phone, password, sign-in identities, profile photo, links, disciplines, payment methods, drafts, notifications, email settings and saved card are removed, and it can never sign in again. Shared Requests, Projects, payments, billing, terms acceptances and audit records stay with their snapshots (RC-009), including the person's messages and uploaded Brief files, so the other person keeps the record they agreed on. A Creative's username stays reserved; their Services stay offline.
- **Locked now, anonymised after 30 days.** Confirming sets Deletion requested at once: signed out everywhere, sign-in refused ("This account is being deleted. Contact Modgeto support if that's a mistake."), public profile and Services offline, paid capacity ended without a refund, saved card and drafts deleted, no more notifications or email. The hourly cleanup anonymises it 30 days later, deleting the profile photo from storage first.
- **Not while work is open.** Deletion is refused while the person has an open Request (not converted, declined, withdrawn or expired) or an Active Project, as Client or Creative; the screen lists them as links. This keeps the rule that only the Creative closes a Project. It also waits while a subscription payment is being confirmed (an automatic charge, or a checkout started in the last hour), so a late payment can't bring paid capacity back.
- **Confirmed with the password,** with the same limit as Change password (5 checks per account per 15 minutes).
- **Admins can cancel it** until it is anonymised: Restore on a Deletion requested account, with a reason and an audit event ("Deletion cancelled"). The account returns to Active, or to verifying if its email or phone wasn't verified. Paid capacity, the saved card and drafts don't come back.
- **Admin accounts** can't delete themselves here; another Admin removes their Admin access first.

**Known limits (quality review).** A sign-in token issued before deletion stays valid until it expires (up to an hour). The browser that deleted the account has its cookies cleared, every page treats the account as signed out, the token can't be refreshed, and most changes need an Active account; a token copied elsewhere beforehand could still read or edit the person's own data until it expires. Snapshots made while the person used Modgeto (for example a Service snapshot with a Creative's name) are part of the shared record and stay as they were.

### D-070 Release journeys, and three PRD §29 gaps closed (24 December 2026, resolves Q12)

**Rulings (owner-approved).**

- **Playwright for end-to-end tests, run locally (Q12).** `pnpm e2e` runs the release journeys against local Supabase, on a phone-sized and a desktop browser, after a fresh database reset each time. It is a dev dependency only; GitHub CI is unchanged because the journeys need the local Supabase stack. `@axe-core/playwright` is installed for the accessibility pass (14d-2).
- **Phase 14d in three parts:** 14d-1 release journeys (RC-001 to RC-009) and PRD §29 edge cases; 14d-2 accessibility (axe and keyboard, WCAG 2.2 AA) and a copy audit against doc 09; 14d-3 an OWASP-aligned security review. RC-010 on real phones stays a manual check for the owner before launch.
- **The price or terms changing while a Client is on Review.** Review sends the price state, total, commitment and terms version it showed. If the server's fresh pricing of the live Service differs, nothing is submitted: "The price or terms changed since you opened this page. Check them again, then submit." The page reloads with the current price, and the terms box is cleared so the terms are read again. The submission acknowledgement (D-002) therefore always covers the terms the Client saw.
- **Changed Service links redirect for 12 months** (PRD line 524), as usernames do (D-047). When a live Service (Published, Unavailable or inactive for capacity) changes its link, the old link leads to the Service for 12 months and stays reserved for it: the Creative's other Services can't take it ("Another of your Services uses this link, or used it recently"), and the same Service can take it back, which ends the redirect. A Draft's link was never public and leaves nothing behind. The public pages now follow both kinds of moved link (D-047 stored old usernames but nothing followed them), keeping the rest of the path (`/configure`, `/brief`, `/review`). A suspended or deleted Creative's old links go nowhere.
- **A Creative keeps a payment method while Clients need one.** Saving payment methods is refused if it would leave, with no active method it offers, a live Service that asks for a commitment, or any Service with a Request at the payment stage: "<Service> needs a payment method Clients can use. Keep one active, or add your new method to <Service> first." Only a save that creates a new gap is refused, so an older gap never blocks fixing a label or adding a method.

**Known limits.** Moved links redirect inside the streamed page, so the browser follows a client-side redirect rather than a 307 status; storefront pages that aren't found also answer with status 200 and the "Page not found" page (both predate this change; noted for 14d-3). Session expiry during editing (PRD §29) is covered by autosave and the sign-in return path, not by an automated test.

### D-071 Accessibility and copy audit (24 December 2026)

**What was checked.** Phase 14d-2 added `e2e/accessibility.spec.ts`: axe's WCAG 2.2 A and AA rules on 47 core screens for Guests, Clients, Creatives and Admins at phone and desktop size; a keyboard check that "Skip to content" is the first stop and works, and that focus is visible on each Tab stop; and a dialog check (focus held inside, Escape closes, focus returns). The product copy was searched against doc 09: the avoid-list terms (§13, §14), exclamation marks and repeated punctuation, emoji, the external payment note wherever payment instructions or details appear, and private reasons on public unavailable states.

**Fixed.**

- The builder's Link field had no programmatic label (axe critical): it now uses the field's control, so "Link" and its description reach screen readers. Its link prefix moved to secondary text for contrast (4.34:1 to above 4.5:1 on the grey).
- The landing page's product preview: "Available for new Projects" used the raw Success green as text (3.14:1); it now uses the Success text token. The selected package's note moved from muted to secondary text on the Indigo tint (4.29:1).
- Copy: the Ready to Start empty state said Requests there were "paid" (doc 09 §13: Ready to Start, not Paid); it now says "the terms agreed and any commitment confirmed". The builder's Add-ons section said "Extras" (doc 09 §13: Add-on, not Extra); it now says "Add-ons".

**Already right.** Every shell has a working skip link, dialogs manage focus, the payment note appears on the Service page, the payment instructions, the builder, settings, onboarding, emails and the Project and admin screens, and public unavailable states give no reason.

**Known limits.** Automated checks find failures, not conformance. Screen-reader announcements, 200% zoom and reflow, and the real-phone pass (RC-010) stay manual checks before launch.

### D-072 Security review fixes (27 December 2026)

**Review.** Phase 14d-3 reviewed the app against the OWASP Top 10 in three parts: access control and input checks in every Server Action and route, the database (row level security, grants, functions with definer rights), and the integrations (Paystack, phone codes, email, files, Turnstile, scheduled jobs, secrets). No Critical or High findings. Confirmed strong: the Paystack webhook (signature over the raw body, constant-time compare, one-time application, amounts checked against the server's price), the payment callback, scheduled-job secrets, Request commands and payments (actor checked under a row lock), admin actions (audited in the same transaction), file uploads and downloads, email escaping and links, phone code storage, `safeNext`, and error messages.

**Rulings (owner-approved).**

- **Sign-in, sign-up and emailed links are limited and checked.** Supabase only sees the server's address, so the limits are ours: sign-in 10 tries per email and 60 per network in 15 minutes; sign-up 5 per email and 20 per network an hour; password reset and "send a new link" 5 per email and 30 per network an hour. Network limits stay loose because many phones share one address on mobile networks. Emails are counted by a hash. Sign-up, sign-in and reset requests also pass the Turnstile check, each with its own action name.
- **"Set a new password" only works from a reset link.** The session must come from an emailed link (sign-in method `otp`) within the last hour; a password session is sent to request a link, and changing a password while signed in needs the current one.
- **A production build never logs codes or emails, and never skips Turnstile** (this replaces the Preview allowances in D-053, D-064 and D-068). `ENABLE_DEV_ROUTES` now only opens the unfinished areas. Without Termii, Brevo or the Turnstile keys, a production build sends no codes, holds emails, starts no Guests and refuses sign-up, sign-in and reset, so all three must be set before opening the site.
- **Real 404s and redirects on shared pages.** The Creative profile and Service pages find their data before answering (`instant = false`), so an unknown Creative is a real 404 and an old username or Service link a real 307. They no longer show a loading skeleton during in-app navigation. An unknown Service of a real Creative still shows the friendly "isn't available" page, now marked `noindex`. The configure, Brief and Review steps keep streaming.
- **Database permissions tightened.** `change_username` and `username_problem` are server-only (direct calls skipped the rate limit and the account's status). Visitors lose TRUNCATE, TRIGGER and REFERENCES on every table and all rights on `admin_users`, `email_delivery_jobs`, `analytics_events` and the Request reference sequence; new tables start the same way. Old usernames and Service links are followed only for public Creatives and Services. A test fails if any function with definer rights other than the eleven reviewed helpers becomes callable by visitors (Postgres gives new functions to everyone by default, which a schema rule can't change).
- **Emailed links move Guest drafts only for this browser's own sign-up.** When sign-up can't move a Guest's drafts yet, a short-lived cookie holds a hash of the email used; the link moves drafts only into that account. Someone else's link can no longer take a Guest's Brief.
- **Phone code limits per number count only the account's own sends**, so other accounts can't block a person's verification. Calls to one number stay bounded by the per-account, per-network and sign-up limits.
- **Smaller fixes.** Emailed links always use `SITE_URL` (or its fixed default) in a production build, never the request's Origin header. Private uploads need an Active or verifying account (not one being deleted). An Admin downloading someone else's private file is recorded in the audit log first; if it can't be recorded, the file isn't given out.

**Known limits.** Signed-out sessions stay valid until their access token expires (up to an hour), as with any token-based sign-in; account status checks cover the risky actions. The Turnstile reply's hostname isn't checked. CSP with script nonces (deferred by the owner) and the Supabase dashboard settings (captcha, secure password change, redirect allowlist) are launch checks, not code.

### D-073 Launch preparation: categories, payment details and the launch switch (27 December 2026, resolves Q6 and Q7)

**Rulings (owner-approved).**

- **Launch categories (Q6):** Design, Development, Writing, Motion and Media, Photography and Video, Marketing, Audio and Music, in that order. A migration adds them to every database (they were only in local test data, and a category is needed to publish); a name an Admin already created is kept. Admins can rename, reorder and hide them later. The fixtures carry the same list, and a test keeps the two in step.
- **Payment details stay free text in V1 (Q7):** each payment method is a type, a name Clients see and free-text payment details (up to 500 characters). It works for any bank, mobile money provider or PayPal address; structured fields per type can come later.
- **A separate launch switch** (amends D-040). `PRODUCT_LAUNCHED=true` opens the app, sign-in, Admin and storefronts in a production build. `/dev` opens only with `ENABLE_DEV_ROUTES=true`, which still opens everything for protected previews and stays unset in Production. Development servers serve everything.
- **The landing page follows the launch switch.** Once launched it shows "Sign in" in the header, a "Create Your Link" button to sign-up and onboarding, and a closing call to action ("Your first Service is free") in place of the launch status panel. Before launch it is unchanged, including locally and on previews. The page is built ahead, so changing the switch needs a new deployment.

Still to come in Phase 15: privacy, terms and refund pages with footer links (15b), and error monitoring with Sentry (15c), all owner-approved.

### D-074 Privacy notice, terms and refund policy (27 December 2026)

**Rulings (owner-approved).**

- **Drafts with placeholders.** `/privacy`, `/terms` and `/refunds` are written from what the app actually does: the data it holds, its six service providers (Supabase, Vercel, Cloudflare R2 and Turnstile, Brevo, Termii, Paystack), retention (D-053, D-061, D-062, D-067, D-068, D-069), browser storage, and the product rules. Nothing about the operator is invented: its legal name and address, the hosting region and transfer safeguard, how long shared records are kept, the minimum age, the refund claim window, and liability and dispute terms stay as [bracketed placeholders] for the owner and a lawyer. The governing law is Nigeria's (Nigeria Data Protection Act 2023).
- **Refunds: no partial refunds.** Paid capacity isn't refunded or credited for part of a month; lowering or ending it takes effect at the end of the paid month; upgrades start a new month with no proration (D-015); deleting an account ends paid capacity without a refund (D-069). Charges made by mistake (twice for one month, after ending paid capacity took effect, or a wrong amount) are refunded in full on request, through Paystack. Client Project payments are outside the policy: Modgeto doesn't collect them.
- **Always public.** The legal pages are served before launch too (Paystack usually asks for them before activating a merchant account); the launch switch (D-073) doesn't hide them. They use a plain layout without the product's Sign in link, which is a 404 before launch.
- **Marked as drafts.** While `LEGAL_DRAFT` is true (`src/lib/legal.ts`), each page shows "Draft for review" and is noindex. Approving them means filling every placeholder, setting it to false and updating the date.
- **Footer links** to all three on the landing page, storefronts and the sign-in screens (sign-up, sign-in, verification). The contact address is modgetdesigns@gmail.com.
- **Keep them current.** Adding a service provider or changing what is stored or for how long means updating the privacy notice in the same change; Sentry (15c) is the next.
- **Onboarding draft cleared (fix found while drafting).** The Creative onboarding draft in browser storage (`mg-onboarding:<userId>`) held payment details and was never removed, not even on sign-out. Finishing onboarding now keeps only what the finished screen shows (username, whether payment set-up was skipped), and sign-out (`clearLocalDrafts`) removes onboarding drafts along with Request drafts.

---

### D-075 Error monitoring with Sentry (29 December 2026)

**Rulings (owner-approved).**

- **Errors only.** Sentry (`@sentry/nextjs`) receives errors: crashes and unexpected failures in Server Components, route handlers, Server Actions (`onRequestError`) and the browser (uncaught errors, and render errors caught by route error pages that didn't come from the server). No performance tracing, logs, session replay or session tracking (the browser's session tracking reports every page load and asks Sentry to store the network address, so it is left out).
- **Server and browser.** Set up in `src/instrumentation.ts` and `src/instrumentation-client.ts`, with `src/app/global-error.tsx` for failures of the root layout. Reports are sent only from production builds that have `NEXT_PUBLIC_SENTRY_DSN`, so local runs and tests send nothing. Vercel supplies the environment (production or preview).
- **The account id only.** A report carries the signed-in account's id (set where the server checks the session, and by the Creative and Client workspaces in the browser, cleared when they close), and nothing else about the person. Every report passes through one scrubbing step (`src/lib/monitoring/scrub.ts`, unit-tested): no email, phone, name or network address (`sendDefaultPii: false`), no cookies, headers or request bodies, no query strings (they can hold sign-in tokens) in the page address, the path Next.js records or breadcrumbs, no console messages, and no values of server variables (`includeLocalVariables: false`). Checked against a production build with a local stand-in for Sentry.
- **Source maps.** Uploaded at build time only when `SENTRY_AUTH_TOKEN` (with `SENTRY_ORG` and `SENTRY_PROJECT`) is set, then removed from the build so they are never served. Without the token, builds skip the upload. Build telemetry to Sentry is off.
- **Privacy notice.** Sentry is named as a service provider, with what error reports contain; its data region and retention are placeholders until the owner creates the project. The owner also turns on "Prevent storing of IP addresses" in the Sentry project settings.

---

### D-076 Database backups and restore checks (29 December 2026)

**Rulings (owner-approved scope: backups and restore checks, no product changes).**

- **Supabase's backups first.** The hosted project runs on Pro or above for daily backups (Free has none, per Supabase's documentation checked 29 December 2026). Point-in-Time Recovery is optional and paid.
- **Our own backups too.** `pnpm db:backup` (`scripts/db-backup.mjs`) saves Supabase's documented dump (roles, schema, data) from `SUPABASE_DB_URL`, never printing it, plus three things the dump alone loses, found by test restores:
  - `privileges.sql`: the exact permissions of every public table, column, sequence and function, and the default permissions. A new project gives anon and authenticated full rights, `TRUNCATE` included, on every table the restore creates, and the dump only adds grants, so a plain restore would undo D-072.
  - `platform-triggers.sql`: our triggers on Supabase's auth tables (`on_auth_user_saved`), which the schema dump leaves out, so sign-up would stop creating profiles.
  - Migration history, so a restored project doesn't run every migration again.
- **Restore checks.** `pnpm db:restore-check` (`scripts/db-restore-check.mjs`) restores a backup into a throwaway local container prepared like a new Supabase project, then requires every public, auth and migration-history row count, and every permission, row level security setting, policy, function body and trigger, to match a fingerprint taken from the source at backup time. It never touches a real project. Checked against the local database, through both the local and the URL path, and shown to fail when the permissions step is left out.
- **Schedule and handling.** Weekly, and before risky migrations; keep 4 weekly and 3 monthly backups. Backups hold personal data: stored encrypted off the computer, never in the repository (`backups/` is git-ignored). The privacy notice says backups are kept up to 3 months, and a deleted account stays in them until they expire.
- **Not covered.** Files in R2 and settings outside the database (Vercel, Supabase Auth, Brevo, Paystack, Termii, Sentry). Protecting R2 against deletion is an open owner decision. Runbook: `docs/runbooks/backups.md`.

---

### D-077 Renewal day after a short month (29 December 2026)

**Ruling (owner-approved).** A paid period renews on the day of the month its billing cycle began, or on the month's last day when the month is shorter: a cycle that began on 31 January renews on 28 February, 31 March and 30 April, not on the 28th from February on. Days are counted in UTC, as `subscription_date` shows them.

- A new cycle (the first payment, an upgrade (D-015), or paying again after paid capacity ended) takes its day from the payment. A continuing period (renewal, or recovery after a missed payment, D-051) keeps the cycle's day.
- The day is stored as `creative_subscriptions.billing_anchor_day`; existing paid periods take it from their current period's start. `public.add_billing_month` (database) and `addBillingMonth` (domain, for sample data) apply the same rule, both tested, including leap years and year ends.
- Also fixed: sample-data mode added a month with JavaScript's `setMonth`, which turned 31 January into 3 March.

---

### D-078 Unused public images are deleted (29 December 2026)

**Ruling (owner-approved).** A public image (profile photo, Service cover, work sample or Brief visual example) that nothing uses is deleted from storage once it is more than 7 days old, the same wait as unused private files (D-062). Until now a replaced or removed image stayed reachable at its address indefinitely.

- **In use** means the owner's profile or Creative profile, a live Service (cover, work samples, visual examples), a Service Draft or unpublished change, a Request's Service, scope or Brief snapshot, or a proposal or agreement refers to it. Snapshots keep their images, so submitted Requests never lose a visual example the Client chose (historical integrity).
- The hourly cleanup (`/api/jobs/cleanup`) handles up to 100 a run. For each image the database checks again under a lock and blocks it, so it can't be added anywhere; then the stored object is deleted from the public bucket only; then the record goes. An image whose object can't be deleted stays blocked and is tried again on the next run. Without file storage set up, nothing is touched.
- An image uploaded but left unsaved for more than 7 days (an onboarding or builder upload never saved) is deleted too; adding it later is refused with the usual "upload it again" message.
- Functions `public_image_in_use`, `unused_public_images`, `retire_unused_image` and `forget_retired_image` run for the server only.

---

### D-079 The rest of the PRD §31 funnels (30 December 2026, follows D-025 and D-063)

**Ruling (owner-approved).** The funnel steps D-063 deferred are recorded, with no screen in V1 (the V1 dashboard is action-focused; Creative analytics is V2 in doc 01). Amended by D-081: Admins get an Insights screen.

- **Profile and Service views are daily counts** in `page_view_counts`: one row per page per day, with nothing about the visitor (no cookie, no id, no stored address), so no consent banner is needed. Funnel ratios come from totals, not per person. The pages are cached, so the browser reports each view after the page loads (`POST /api/views`, always answered 204). Not counted: crawlers, link previews, monitors, headless browsers, prefetches, the Creative's own views, pages that aren't public (Draft, paused or moderated Services, suspended Creatives), and more than 120 views an hour from one network. That limit keeps a one-way hash of the network address, deleted after a day with every rate-limit record (D-067). The privacy notice says so.
- **Configuration started and Brief started** are raised by the database: a new draft (saved from the visitor's first choice, D-054) and its first answer. They are recorded against the Guest or signed-in account that already exists then; no new identifier.
- **Brief completed** (a Client or Guest reaches Review with every required answer), **Creative reviewed** (the Creative first opens a Request) and **First link shared** (a Creative first copies or shares a link) are reported by the screens. `note_funnel_step` checks each against the person's own records and records it once: once per draft, once per Request, once per Creative.
- All of it is server-only, ids only, never Brief content. The browser-side pieces live in `src/features/analytics/`.

---

### D-080 Stored files are copied weekly (30 December 2026, closes the open question in D-076)

**Ruling (owner-approved).** The R2 buckets are protected against deletion by a weekly copy, made with the database backup, rather than R2 bucket locks. R2 has no object versioning, and a bucket lock would block the deletions Modgeto must make (unused images D-078, expired Guests D-068, anonymised accounts D-069, files that fail their check D-062, the 1-day `incoming/` clean-up), some of which are not retried.

- `pnpm files:backup` lists both buckets and downloads new or changed files into a folder (`FILES_BACKUP_DIR`, on an encrypted drive). It never writes to or deletes from R2, and uses its own read-only R2 token kept only on the operator's computer, so a leaked app token can delete files in R2 but not the copy.
- Temporary uploads (`incoming/`) are skipped. A file gone from R2 stays in the copy for 90 days, then is removed: the privacy notice's 3-month backup retention now names uploaded files too.
- Unsafe object names (absolute paths, `..`) are never written outside the folder. A failed download is retried on the next run.
- Also: two-factor sign-in on the Cloudflare account, and the app's R2 token limited to object access on the two buckets (D-060).

### D-081 Admin Insights (1 January 2027, amends D-079)

**Ruling (owner-approved).** The Admin workspace gets an **Insights** screen in V1 (`/admin/insights`), reversing D-079's "no screen in V1" for Admins only. Creative analytics stays V2 (doc 01).

- **Sections (owner's choice):** platform totals; growth per day (sign-ups, Services published, Requests submitted, Projects started, Profile and Service views); the three PRD §31 funnels; the PRD §31 core metrics; and system health. A 7, 30 or 90 day period, in UTC.
- **Totals and ratios only.** One database function, `admin_insights`, computes everything and checks the caller is an Admin itself; it returns counts, medians and ratios, never names, email addresses, messages or Brief content (PRD §31). Signed-in non-Admins get `NOT_ADMIN`.
- **How the numbers are counted.** Funnels count how many reached each step in the period: distinct people for Creative activation, events (and page views) for the Client funnel, distinct Requests for the commercial funnel. A step can exceed the one before it when people entered it in the period from an earlier one. Activation rate: of those who signed up in the period, how many have published a Service. Request conversion: Requests submitted per Service view. Project start conversion: of Requests submitted in the period, how many have started a Project. Free-to-paid: Creatives on a paid plan (Active or Past due) out of all Creatives, now. Times are medians. Percentages are whole numbers rounded half up, with integer arithmetic.
- **System health** covers what Modgeto runs itself: the email queue, file scanning, subscription billing, the three schedules, and rate-limit records in the last 24 hours. Each schedule notes its runs in `job_runs` (server only; a failed note never fails the job). Errors, uptime and function logs stay in Sentry and Vercel.
- **Charts are our own SVG and HTML**, with no chart library (owner's choice). Each chart states its meaning in text and opens its numbers as a table, so nothing relies on colour, shape or hover (CLAUDE.md §8, §14).
- **There is no browser extension** in Modgeto, so there is nothing of that name to count.

### D-082 Pre-launch review fixes (1 January 2027, amends D-050)

**Ruling (owner-approved).** A pre-launch review of copy, product rules and security found no Critical or High issues. The owner chose to fix every group now, with Admin two-factor sign-in as a runbook step only.

- **Launch fails closed.** In Production the product opens only when `PRODUCT_LAUNCHED=true` **and** `DATA_SOURCE=supabase` (or on a protected preview with `ENABLE_DEV_ROUTES=true`). A launch without real data would otherwise serve the sample storefronts and a simulated Admin to everyone.
- **Required settings are named at start-up.** A Production server logs `[launch] Required settings are missing or wrong: ...` with setting names only, never values, when a required setting is missing or `DATA_SOURCE`, `EMAIL_DELIVERY` or `PHONE_CODE_DELIVERY` has the wrong value.
- **Emails wait for a real sender.** Production Brevo delivery without `BREVO_SENDER_EMAIL` is treated as off: emails stay queued instead of going out from a placeholder address. The sender must be on a domain verified in Brevo.
- **Preview links point at the preview.** Without `SITE_URL`, a Vercel Preview uses its own branch address for emailed links; Production falls back to the Vercel address.
- **Server Actions wait for launch.** Pages are closed before launch, but an action can still be called directly. Every Server Action now checks `actionsEnabled()` (real data and the product open) and refuses until launch.
- **Proposal totals are checked by the database.** `send_proposal` refuses a total that is not the subtotal, less the discount, plus each charge worked out on the discounted amount (`BAD_TOTAL`). Percentage charges are in basis points up to 100%, rounded half up with integer arithmetic.
- **One idempotency key, one Service.** A key already used for a different Service is refused (`KEY_REUSED`), so a repeated key can never return another Service's Request.
- **Waiting declarations can be answered while final terms wait (amends D-050).** While a Request is Awaiting terms acceptance, the Creative may confirm the amount received for a declared payment that is still waiting, as they already could while Ready to Start. A confirmation that answers no declaration is still refused. Enforced in the domain and in `confirm_payment`.
- **Sign-in limits can't lock a person out.** The tight limit (10 in 15 minutes) counts one email from one network; a wider per-email ceiling (50 in 15 minutes) still stops guessing spread across networks. Keys are hashes, so the limit table never holds an email address.
- **Headers.** `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`, and `payment=()` and `usb=()` join the Permissions-Policy. The full Content-Security-Policy is still deferred.
- **Wording.** "Service order" becomes "Arrange your Services" and "Order on your profile" becomes "Position on your profile" (CLAUDE.md §12). Insights says "subscription payment problems". Custom Quote reads "Request a Quote" (docs/06 §23). The Payment declared email button reads "Confirm Amount Received" (docs/09). Sample-data notifications use the same words as the database ("Quote accepted" for a quote; the Creative's Ready to Start note adds "Start the Project when you're ready.").
- **Admin account safety** is a launch runbook step: a long unique password and two-factor sign-in on every provider account and the email account. Sign-in stays email and password (CLAUDE.md §6); in-app two-factor is not added.
- **Launch runbook** also covers Supabase Auth password rules (minimum 8, leaked-password protection), Termii SMS settings, a Paystack test-mode webhook on the Preview, and the scanner daemon's settings.

---

## 6. Tracked Risks

These are not decisions. They should be validated early.

- **Termii international delivery:** phone OTP is mandatory for all users, including international Clients. Test delivery coverage outside Africa early.
- **Paystack USD:** USD billing requires an eligible Paystack merchant account. Each capacity × market price becomes a separate Paystack plan (up to 18 paid plans).
- **Supabase auth email:** configure Brevo as custom SMTP for Supabase Auth so verification and recovery emails are not limited by Supabase's default sender.
