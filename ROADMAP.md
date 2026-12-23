# Modgeto V1 Implementation Roadmap

**Status:** Draft for review  
**Date:** 10 November 2026  
**Derived from:** `CLAUDE.md` and `docs/01`–`docs/10` (decisions log wins on conflicts)

This is a working build plan, not a product spec. It doesn't add product behaviour. Where the docs leave a gap that blocks a phase, it's listed under **Open questions** and needs a ruling in `docs/10-decisions-log-v1.0.md` before that phase starts.

Strategy (D-022): build the UI first against typed fixtures, and build and test domain logic from day one. Supabase and integrations come after.

---

## Phase 0: Repository and tooling scaffold

- [x] Make the first commit on `main` (the repo has no commits yet). Add `.gitignore` and `.env.example`.
- [x] Next.js 16 (App Router), React 19, and strict TypeScript with pnpm, using a `src/` directory and `@/` path alias.
- [x] ESLint, Prettier, and the scripts `typecheck`, `lint`, `test`, and `test:watch`.
- [x] Vitest configured for `src/lib/domain`.
- [x] Tailwind CSS v4 (CSS-first `@theme`, no JS config).
- [x] shadcn/ui init (Tailwind v4 compatible, Base UI per D-034) and Lucide.
- [x] Inter via `next/font`.
- [x] Create the folder skeleton from CLAUDE.md §15: `components/{ui,layout,service,brief,request,project,payment,subscription,notifications}`, `features/*`, `lib/domain`, `lib/fixtures`, `types`, `styles`.
- [x] CI (optional, recommended): typecheck, lint, and test on every push.

**Start now, in parallel (long lead times, tracked risks in D-xxx §5):**
- [x] Paystack merchant account (Live, Pre-Approved, 10 Nov 2026). Website: https://modgeto.vercel.app
- [ ] Paystack: finish compliance (Pre-Approved → fully approved) and get USD enabled (dashboard shows NGN only).
- [x] Prelaunch landing page live at https://modgeto.vercel.app (D-033). `modgeto.com` is not registered yet.
- [ ] Termii account and an international OTP delivery test. (Account and Nigerian voice route ready 22 Dec 2026; international test still to do.)
- [x] Vercel account and project (deploys from `main`).
- [ ] Supabase, Cloudflare R2, and Brevo accounts.
- [ ] Register `modgeto.com`, then set `SITE_URL` in Vercel.

**Exit:** `pnpm dev` runs, and `pnpm typecheck && pnpm lint && pnpm test` pass. **Met 10 Nov 2026.**

---

## Phase 1: Design tokens and visual foundation

Source: doc 08, doc 07 §7–18, CLAUDE.md §11.

- [ ] Palette scales in `@theme`: primary, secondary, tertiary, neutral, and semantic (success, warning, danger, info) with their subtle and border variants.
- [ ] Semantic tokens (`--background`, `--surface`, `--foreground-*`, `--border*`, `--primary*`, `--focus`, …) and the shadcn variable mapping.
- [ ] Radius (6/8/12/16/full) with D-032 usage, shadows (sm, md), and the spacing scale (4–80).
- [ ] Large light-weight numeral style for attention counts and prices (D-031).
- [ ] Breakpoints: Tailwind defaults plus a 1440px large-desktop breakpoint (doc 06 §10).
- [ ] Typography role utilities: Display, H1–H4, Body Large, Body, Body Small, Label, Caption. Doc 07 §55 says we set the sizes ourselves in code.
- [ ] Motion durations and easing, plus `prefers-reduced-motion` handling.
- [ ] The brand gradient as a single utility, for decorative use only.
- [ ] Light mode only.

**Exit:** a token reference page that renders under `/dev`.

---

## Phase 2: Domain core (`src/lib/domain`), test-first

Pure TypeScript with no React and no I/O. Every module ships with Vitest tests.

### 2a. Money
- [x] `Money { amountMinor: bigint; currency }` for NGN, USD, GBP, and EUR (D-013). Add, subtract, compare, and multiply by an integer.
- [x] Percentage of an amount with round-half-up at the line where it's applied (D-012).
- [x] Formatting with `Intl` (₦150,000, +₦80,000, and so on) and parsing of form input into minor units.
- [x] Serialization helpers so a bigint can cross Zod, forms, JSON, and the database.

### 2b. Pricing engine
- [x] Pricing modes: FIXED, STARTING_FROM, QUANTITY, PACKAGE, CUSTOM_QUOTE.
- [x] Line items: base or package, then quantity items, add-ons (with quantity), paid options, and the delivery modifier, which can be fixed or a percentage of the subtotal before delivery (D-010).
- [x] Discount (in proposals only, D-011) and additional charges (Service level and proposal), giving the Final Total, which can't go below zero.
- [x] Commitment as a percentage of the Final Total (D-012).
- [x] Outstanding balance: total minus confirmed payments.
- [x] Price state output: Calculated, Estimated, or Quote Required.
- [x] Validation: quantity min/max, required option groups, single vs multiple selection, and prerequisite dependencies with an "Add prerequisite" hint.

### 2c. Subscription capacity
- [x] The D-001 price table exactly as written. Tests must assert that 5 < 4 and 10 < 9.
- [x] Capacity consumption: PUBLISHED and UNAVAILABLE use a slot.
- [x] The free-Service rule and the deterministic fallback in D-016.
- [x] Downgrade allocation and upgrade/downgrade timing (D-015): upgrade is immediate with no proration, downgrade is scheduled, past due gets a 7-day grace period.

### 2d. State machines (transition, actor guard, preconditions)
- [x] User account: PENDING_VERIFICATION, ACTIVE, SUSPENDED, DELETION_PENDING.
- [x] Service lifecycle, plus the moderation overlay (D-003) and unpublish returning to DRAFT (D-005).
- [x] Request: the full D-007 status set including `AWAITING_TERMS` (D-006) and the `AWAITING_CLIENT` sub-types.
- [x] CommercialProposal: PROPOSED, then ACCEPTED, REJECTED, SUPERSEDED, or EXPIRED, with quote validity (D-017).
- [x] Project: ACTIVE to COMPLETED, Creative only.
- [x] Subscription: FREE, ACTIVE, PAST_DUE, EXPIRED, CANCELLED.

### 2e. Policies and derivations
- [x] `canAcceptNewRequest` (LIMITED doesn't block) and `canGoPublic`.
- [x] Publish validation that returns blockers mapped to Builder sections.
- [x] `readyToStart` derivation, commitment satisfaction (only confirmed amounts count), and the final-terms rule (D-002).
- [x] Brief validation: one-level conditions, hidden questions never block, visible required questions must be answered.
- [x] Username rules (PROF-003) and the reserved-word blocklist (D-021).
- [x] File rules (D-018).
- [x] A Creative can't request their own Service, and a suspended user can't take protected actions.

### 2f. Actor-facing status language
- [x] Map domain statuses to Creative and Client labels and groupings (doc 04 §46–47, revised by D-006 and D-007).
- [x] Map each status to a StatusBadge intent (doc 08 §15).

### 2g. Scenario tests
- [x] Every scenario in doc 03 §78–92, using the D-001 prices.

**Exit:** domain coverage close to 100%, and every invariant in doc 03 §03P has a test. **Met 10 Nov 2026:** 161 tests, ~96% line coverage (`pnpm test:coverage`). Code in `src/lib/domain/`.

---

## Phase 3: Domain types, Zod schemas, fixtures, and the data-access seam

- [x] `src/types`: entity types from doc 03 updated with the D-xxx rulings, plus the snapshot types (service, scope, brief, price, terms, commitment).
- [x] Zod schemas shared between forms and Server Actions.
- [x] Repository interfaces in `features/*`, with a fixture implementation now and a Supabase implementation in Phase 8. Screens never import fixtures directly.
- [x] Fixtures (`src/lib/fixtures`):
  - [x] A Creative in each availability state (Ada AVAILABLE, Tunde LIMITED, Mira UNAVAILABLE; fictional people, `example.com` emails).
  - [x] One Service for every pricing mode.
  - [x] A Brief with every question type, including visual and conditional questions.
  - [x] A Request in every status.
  - [x] Proposal history with superseded versions.
  - [x] Partial and full payments.
  - [x] Active and completed Projects.
  - [x] Every subscription state.
  - [x] Notifications.
  - [x] Admin data.

**Done 12 Nov 2026.** Types in `src/types`, schemas in `src/lib/schemas`, fixtures in `src/lib/fixtures` (Requests built by running the real state machine), repositories behind `src/features/data`. 195 tests.

---

## Phase 4: Generic UI primitives (`components/ui`)

Source: doc 07 §21–23.

- [x] Button, IconButton, Link, Input, Textarea, NumberInput, Select, Checkbox, RadioGroup, and Switch.
- [x] FormField, which centrally handles labels, description and error IDs, `aria-invalid`, and the required state.
- [x] Badge, StatusBadge, Avatar, and Card.
- [x] Dialog, Drawer, and Sheet (a drawer on desktop becomes a full-screen sheet on mobile), with focus trap, Escape to close, and focus returned on close.
- [x] Tabs, SectionNavigation, DropdownMenu, Popover, Command, Tooltip, and Toast.
- [x] Skeleton, EmptyState, and ErrorState.
- [x] A SelectionCard base: a real radio or checkbox underneath, and a selected state that doesn't rely on colour alone.
- [x] `/dev/components` route, returning not-found in production unless explicitly enabled.

Each component must pass the CLAUDE.md §17 component gate before it's used in a screen.

**Done 13 Nov 2026.** shadcn/ui on Base UI, restyled to the doc 08 tokens in `src/components/ui`. FormField is built on Base UI Field. Dialogs become bottom sheets and Sheets become full screen on phones. SelectionCard sits on a real radio or checkbox group. Overlays were checked in Chrome at 390px and 1366px: no sideways scroll, focus trapped, Escape closes, focus returned. `/dev/components` returns 404 in production unless `ENABLE_DEV_ROUTES=true`. D-037 (status text and control border tokens) and D-038 (optional-field marking) approved 13 Nov 2026.

---

## Phase 5: Layout shells and route skeleton

- [x] Shells per D-031: PublicLayout, AuthLayout, CreativeAppShell (top pill bar on desktop; bottom nav plus a More sheet on tablet and mobile), ClientAppShell (top pill bar on desktop and tablet; bottom nav on mobile), AdminAppShell (sidebar), BuilderShell, and ConfigurationShell.
- [x] SectionSidebar for pages with sub-navigation (Requests groupings with counts, Builder sections, Settings, Account).
- [x] Supporting layout: PageContainer, PageHeader, Section, SectionHeader, FormContainer, DashboardGrid, SplitLayout, StickySummary, and BottomActionBar.
- [x] Route tree:
  - `/[username]` and `/[username]/[serviceSlug]`, plus the configure, brief, and review steps
  - `/auth/*`
  - `/app/*` for the Creative and Client workspaces
  - `/admin/*`
  - `/dev/*`
- [x] Workspace switcher and account menu (Client-only users see "Become a Creative").
- [x] Global not-found, error, permission-denied, and resource-unavailable pages.

**Done 13 Nov 2026.** Shells and layout components in `src/components/layout`. 60 routes, each with a placeholder that names the Phase 7 screen and its spec. Workspaces at `/app/creative` and `/app/client` (D-039). Unfinished areas are private in production (D-040). The fixture viewer is in `features/auth/viewer.ts` until Phase 9. Checked in Chrome at 390, 820 and 1366px: no sideways scroll, skip link first in tab order, More drawer, account menu and Admin menu all working.

---

## Phase 6: Product components

Every component gets a showcase entry. Doc 07 §24–30 has the full list.

- [x] **service:** ServiceCard, ServiceStatusBadge, PackageCard and PackageSelector, DeliverableList, AddOnCard and AddOnSelector, OptionGroup and OptionCard, QuantityControl, DeliveryOption, and RevisionSummary.
- [x] **pricing:** MoneyDisplay, PriceModifier, PriceBreakdown, EstimatedPrice, PriceDifference, and CommitmentSummary. CLAUDE.md §15 has no `pricing/` folder, so these go under `service/` unless we add one.
- [x] **brief:** BriefSection, BriefProgress, QuestionRenderer, the question type components, and FileUploader (UI only: progress, retry, remove).
- [x] **request:** RequestCard, RequestStatus, RequestSummary, ScopeSummary, ProposalCard, ProposalComparison, ClarificationPanel, and TermsPanel.
- [x] **payment:** PaymentInstructions (always states that Modgeto doesn't collect Client Project payments), PaymentDeclarationForm, PaymentConfirmationForm, PaymentRecord, and CommitmentProgress.
- [x] **subscription:** CapacitySelector (shows both discount points), CapacityUsage, CapacityPrice, ServiceAllocation, and SubscriptionStatus.
- [x] **project:** ProjectCard.
- [x] **notifications:** AttentionItem, NotificationItem, and StatusTimeline.

**Done 13 Nov 2026.** About 45 components in `src/components/{service,brief,request,payment,subscription,project,notifications}`. The pricing components live in `service/price.tsx`. They're shown with fixture data at `/dev/components/product`. Formatting helpers are in `lib/format.ts`, and the headline-price logic is `servicePriceSummary`, both tested. Forms use React Hook Form with the shared Zod schemas. Selection grids size to their container, so they stay readable inside narrow panels. Checked in Chrome at 390px and 1366px: no sideways scroll, Brief validation moves focus to the first problem, the conditional question appears, uploads show progress and retry, the capacity cards work with the arrow keys, and no console errors.

---

## Phase 7: Screens on fixtures

Each screen covers mobile, tablet, and desktop in the same task, includes empty, loading, and error states, and passes the CLAUDE.md §18 screen gate.

The order follows CLAUDE.md §20. Rows marked ➕ are screens from the doc 06 inventory that §20 doesn't place. Their position here is my proposal and needs confirming (see Q5).

| # | Screen(s) | Notes |
|---|---|---|
| 7.1 ✅ | Creative Public Profile | Available, Limited, and Unavailable states. No Selected Work section when there are no samples. **Done 15 Nov 2026.** Known issue: an unknown username shows Not Found but returns HTTP 200, because the page streams. Revisit with Supabase data in Phase 8. |
| 7.2 ✅ | Service Detail and Service Unavailable | Pricing language for each mode. No private reasons shown. **Done 16 Nov 2026.** A sticky summary on desktop and a sticky Configure bar on phones. Paused Services stay readable but can't be configured. Hidden or unknown Services show an unavailable page that links to the Creative's other Services. |
| 7.3 ✅ | Client Configuration | Adaptive steps, sticky or collapsible summary, back navigation keeps answers. **Done 16 Nov 2026.** Package or Scope, Customise and Delivery steps, with empty steps skipped and each step on its own URL. The running price shows on a sticky panel (desktop) or a bottom bar with a drawer (phone), plus a "Still to choose" list. Prerequisites get an Add button; changing package removes add-ons it doesn't allow; CFG-007 shows a notice when the Service has changed. Drafts are saved in localStorage until Phase 9 moves them server-side (D-024). |
| 7.4 ✅ | Client Brief | Section by section, validation focus, upload states. **Done 16 Nov 2026.** One section per URL, with the Creative's introduction first. Section progress shows in the side panel on desktop and as a bar on phones. Continue checks the current section and moves focus to the first problem; hidden conditional questions don't block. Answers and uploaded file names survive a reload, and a "Saved on this device" note shows after each change. Questions can now carry a description and example guidance (BRF-003). Uploads are simulated until R2 arrives in Phase 10. |
| 7.5 ✅ | ➕ Auth screens and Client Identification | Sign up, sign in, verify email, verify phone (OTP UI), forgot and reset password, expired link. Needed for the Review step's identity handoff. **Done 16 Nov 2026.** The screens run on a clearly labelled simulated backend (`features/auth/simulated-auth.ts`) that Phase 9 replaces with Supabase and Termii. `next` is checked by a tested `safeNext` rule, so it only returns to same-site paths. Covers the one-time-code field, show/hide password, resend countdowns and expired-link states. Code limits are in D-041 (approved 19 Nov 2026). |
| 7.6 ✅ | Review and Submit, and Request Submitted | Terms acknowledgement and a "what happens next" explanation. **Done 19 Nov 2026.** Review covers the Creative, scope, every Brief answer (each with an Edit link), price and commitment, terms acknowledgement (D-002), what happens next and account status. Submit lists anything still missing and moves focus to that list (CFG-005). One idempotency key per draft plus an in-flight guard (CFG-006), confirmed with a double-tap test. `features/requests/snapshot.ts` now builds the submission snapshot, and the fixtures use it too. Submission is simulated until Phase 8. |
| 7.7 ✅ | ➕ Creative Onboarding | Introduction, public identity, profile, business preferences, payment setup (skippable), first Service. **Done 19 Nov 2026.** One step per URL, with progress saved after each step and a "Continue where you left off" option (PROF-006). The username check is a real Server Action against the repositories: taken and reserved names are rejected and available ones confirmed (PROF-003). Payment methods are a label plus free-text details until Q7 settles the fields per method type. The profile is stored in the browser until Phase 9 creates it on the server. |
| 7.8 ✅ | Creative Dashboard | Attention priority order, new-Creative checklist, no-request state with Copy My Link. **Done 19 Nov 2026.** Greeting with the Creative's link and Copy My Link, which uses the phone's share sheet where available (PUB-008). Attention items follow the docs/06 §46 order and link straight to the Request when there's only one. Also shows open-Request counts by group, active Projects, Service capacity and quick actions. New Creatives see an activation checklist instead. The attention logic is tested in `features/creative-profile/dashboard.ts`, and the D-027 who-owes-a-reply rule is in `features/requests/model.ts`. |
| 7.9 ✅ | Services | Capacity summary, filters, muted inactive Services with Increase Capacity. **Done 19 Nov 2026.** Capacity in use shows near the heading. Search by name and status filters with counts. Each card shows its status, price, turnaround and last update, with Edit Service and a menu: Preview, Copy link, Duplicate as a Draft (SRV-015), Pause or resume new Requests, and Archive behind a confirmation. Subscription-inactive Services lead with Increase Capacity. Published Services are reordered with Move up and Move down buttons (SRV-014), and each move is announced to screen readers. Changes are simulated in the browser until Phase 8 adds Server Actions. |
| 7.10 ✅ | Service Builder (10 sections) | Non-linear sections, Brief Builder with Move Up/Down, Preview and Publish blockers, capacity-blocked publish leading to upgrade and back to the draft. **Done 20 Nov 2026.** One URL per section (`?section=`), each marked Complete, Needs attention, Incomplete or Optional (docs/06 §55). Problems come from the domain's `publishBlockers`, which now routes item-level price problems to the section that owns the item. Autosave shows Saving, Saved or Couldn't save with Retry. Pricing adapts to each of the five models; lists use Move up and Move down with focus kept on the moved item. The Brief Builder edits questions in a side sheet (full screen on phones), supports one-level conditions and moving a question to another section, and has an answerable preview. Preview and Publish has a readiness checklist linking to each section, plus previews of the Service page, configuration and Brief. When all slots are in use, Publish opens a capacity dialog whose Increase Capacity link carries `returnTo` back to the draft. Edits to live Services are kept as unpublished changes (D-042, approved 20 Nov 2026). Writes are simulated in this browser (`features/services/simulated-services.ts`) until Phase 8. Also fixed: the shell navigation now reads the current path under Suspense, so dynamic Creative routes prerender. |
| 7.11 ✅ | ➕ Public Profile Management and Settings | Settings includes payment methods and notification preferences. **Done 20 Nov 2026.** Public Profile has panels for public information, availability, professional links (Move up and Move down), selected work (from each Service's samples, PUB-007), Service order and share links, plus a preview using the real profile component. Settings covers Account and security (verification status and password change), Creative profile (username and link; changing it waits for Q9), Business preferences, Payment methods (add, edit, pause, remove; shows which Services offer each) and Notifications (an email switch per event, in-app always on, D-043). Each form shows "Unsaved changes" until saved. The profile fields are shared with Onboarding, and the Service Builder reads the saved profile and methods; publish checks count only offered methods. Saves are simulated in this browser (`features/creative-profile/simulated-profile.ts`), so the public page still shows the repository data until Phase 8. |
| 7.12 ✅ | Creative Requests list and Request Detail | Accept, Request Changes, Proposal Editor, clarification, Confirm Payment, Ready to Start, Start Project. **Done 20 Nov 2026.** The list groups Requests as New, Awaiting Client, Awaiting Payment, Ready to Start and Closed (docs/04 §46), with counts and search; the group is in the URL so Dashboard links land on it. The detail has Overview, Scope, Client Brief, Agreement, Payment and History, and shows only the actions `availableRequestActions` allows. Commands live in `features/requests/request-actions.ts` (pure and tested, for Phase 8 Server Actions too): accept, propose (changes or quote, with discount, charges, commitment and quote validity), ask, decline, confirm payment, not received, adjust (D-030) and Start Project, plus the Client commands for 7.13. The Proposal Editor shows live totals and a comparison with the current terms. The received amount starts empty, so the Creative enters what actually arrived (PAY-005), and a declaration confirmed for less reads Partly received. A proposal now counts as the Creative replying (D-027). Brief answers are a shared `BriefAnswers` component. Writes are simulated in this browser (`simulated-requests.ts`); Projects started here are stored for 7.16 to show. |
| 7.13 ✅ | ➕ Client Home, Requests list, and Request Detail | Proposal review, clarification, Accept Terms, payment instructions and declaration, partial payment, waiting state. **Done 20 Nov 2026.** Client Home lists what needs the Client in the docs/04 §20 order (changes, quote, question, terms, payment), each linking to the right section, then active Requests, active Projects and recent activity (`features/requests/client-home.ts`, tested). The Creative and Client Requests lists are now one shared component (`requests-list.tsx`). The Client detail compares the proposal with the current terms, accepts or declines it, asks about it without changing the status (D-027), accepts final terms (D-002), shows payment instructions at the payment stage and declares payments. It never offers Start Project. New message-only commands let the Client ask about a proposal and the Creative reply (D-027). |
| 7.14 ✅ | ➕ Notification centre | Read/unread, timestamps, deep links. **Done 3 Dec 2026.** One centre per workspace: each notification shows in the workspace it links into (D-039), grouped Today, Yesterday and Earlier, with an Unread filter, Mark all as read and a link to email settings (D-043). Opening one goes straight to its Request and marks it read (click, Enter or middle-click). The header badge counts only that workspace's unread items and updates as they're read. Request commands now notify the other person per NOT-002 and D-028 (`features/notifications/model.ts`, tested), so an action by Ada appears in Kemi's centre. Fixture notification links were stale (`/app/requests/…`, 404 since D-039) and now point into the right workspace, with a test. Read state and new notifications are simulated in this browser until Phase 8. |
| 7.15 ✅ | Subscription | Overview, capacity selector, downgrade allocation, Paystack-pending state. Honour `returnTo` from the Builder's capacity dialog (7.10). **Done 3 Dec 2026.** Overview (status, capacity in use, monthly price, renewal), the 1–10 selector with both D-001 discount points, the billing market chosen once at the first upgrade (D-014), upgrades paid now at the full price with a new monthly cycle, downgrades scheduled for the period end with Service allocation and D-016 defaults (D-015), a Keep option to undo a scheduled change, past-due Pay now, renewal after expiry, the free Service choice (SUB-003) and billing history (SUB-008). Capacity changes only when "Paystack" confirms, never on return alone (docs/06 §72); checkout and the webhook are simulated until Phase 12. Confirmation reactivates inactive Services that fit (SUB-007). `returnTo` from the Builder is checked by `safeNext` and shown as Back to your Service. The Services screen and Builder read the same subscription. Rules live in `features/subscriptions/plan.ts` (tested). |
| 7.16 ✅ | Projects | Creative and Client lists and detail, Close Project confirmation. No V2 features. **Done 3 Dec 2026.** Active and Completed groups (docs/04 §13, §23) with search; the group is in the URL. Detail has Overview, Agreed scope, Brief, Commercial summary, Payment summary and Original Request (docs/04 §44, §50), and says Modgeto does not collect Client Project payments. Only the owning Creative sees Close Project on an Active Project; the confirmation explains the V1 boundary (docs/06 §74). `features/projects/model.ts` holds the pure, tested Close command and the "Project completed" Client notification (NOT-002); "Project started" now opens the Project. Projects started or closed in this browser are simulated in the Request store until Phase 8. |
| 7.17 ✅ | ➕ Client Account | Profile, Security, Notifications. **Done 3 Dec 2026.** Profile edits the Client's full name (AUTH-005) and shows email and phone with their verification state; Security changes the password; Notifications has an email switch per NOT-002 Client event, with in-app always on (D-043). The contact details, password and email-switch panels now live in `features/auth/account-panels.tsx` and Creative Settings uses the same ones. Account deletion stays out until Q10 (Phase 9), as in Creative Settings. Saves are simulated in this browser (`simulated-account.ts`) until Phase 9; a changed name shows only on this screen until then. |
| 7.18 ✅ | Admin | Overview, Users, Services and Categories, Requests, Projects, Subscriptions, Capacity Pricing, Billing Events, Moderation, Audit, Platform Settings. Dense tables on desktop become cards on mobile. The admin sidebar's `usePathname` needs the same Suspense wrapper as the Creative shell (7.10) before admin dynamic routes are built. |
| 7.18a ✅ | Admin: shell, Overview, Users, Moderation | **Done 3 Dec 2026.** Delivered in five parts (approved 3 Dec 2026). The admin sidebar reads the current path under Suspense. Overview has Needs attention, Platform snapshot, Recent activity and Quick actions (docs/04 §26). Users has All, Creatives, Clients and Suspended with search by name, email, phone or username (docs/05 §25), as a table on desktop and cards on phones (`components/ui/responsive-table.tsx`, docs/06 §77). User Detail shows Account, Verification, Creative profile, Subscription, Services, Requests, Projects, Moderation and Audit history (docs/04 §27), read-only, with Suspend and Restore behind a required reason, confirmation and audit event (docs/05 §26, docs/06 §78); an Admin can't suspend their own account. Moderation lists suspended accounts, platform-disabled Services and moderation history. Rules live in `features/admin/model.ts` (tested); writes are simulated in this browser (`simulated-admin.ts`) until Phase 8. Also fixed: section navigation counts were just under 4.5:1 contrast. Q11 resolved as D-045. |
| 7.18b ✅ | Admin: Services and Categories | **Done 3 Dec 2026.** Services has All, Published and Platform disabled with search by Service or Creative (docs/04 §28). Service Detail is read-only (Status, Overview, What's offered, Requests, Moderation history) with Disable and Restore behind a required reason, confirmation and audit event (docs/05 §27, docs/06 §78). Moderation is an overlay: the Creative's own setting is shown separately and never changed, and restoring never republishes. Categories supports add, rename, disable or enable and Move up or Move down, never delete, and keeps at least one available (docs/05 §28). Rules live in `features/admin/services-model.ts` (tested); writes are simulated in this browser until Phase 8, and the Service Builder still reads categories from the repository until then. |
| 7.18c ✅ | Admin: Requests and Projects | **Done 4 Dec 2026.** Requests has All, In negotiation, Payment, Ready to Start and Closed with search by reference, title, Service or person; Projects has All, Active and Completed (docs/04 §29). Request Detail shows participants, Submitted selection, Agreed scope, Brief, Negotiation (proposals, questions and replies, terms), Payment record, History and Audit events (docs/05 §29); Project Detail shows the V1 Project record plus Audit events. Both are read-only, with no participant actions anywhere. Admin status language is neutral and third-person (`adminRequestLabel`, tested); history names both people. Both read this browser's simulated Request state so they match what participants see. Also: `ResponsiveTable` columns can take the full card width on phones (`wideOnCard`), and a missing Project now uses an h1 heading. |
| 7.18d ✅ | Admin: Subscriptions, Capacity Pricing, Billing Events | **Done 4 Dec 2026.** Subscriptions has All, Active, Past due and Expired with search by name, username or email. Each row shows purchased capacity, Services in use, price, market and period end (docs/04 §30). Subscription Detail shows capacity, capacity in effect, the billing period and grace end, the Paystack codes, Services with the free Service marked, billing events and audit (docs/05 §30). It reads this browser's simulated subscription. Billing Events lists every Paystack event, grouped into Payments, Failed payments and Changes, with search by Creative or reference. Capacity Pricing is read-only (D-046, approved 4 Dec 2026): it shows the D-001 prices for both markets, marks the 5- and 10-Service discounts, and lists the effective-dated price periods. A test checks that the table matches D-001 exactly. Everything here is platform billing only and has no actions. |
| 7.18e ✅ | Admin: Audit and Platform Settings | **Done 4 Dec 2026.** Audit lists every event newest first, grouped by Accounts, Services, Requests, Projects and Subscriptions, with search by action, person, reason or record (docs/04 §31). Records show readable names and link to their Admin page. Event Detail shows who, when, the record, the state before and after (in words, never raw enums), and the reason. Events made in this browser by suspensions and moderation appear too. Platform Settings is read-only (D-045): phone and email verification limits (AUTH-004, D-041), subscription rules (D-001, D-014, D-015), links to Capacity Pricing and Categories, and whether preview areas are served (D-040). With 7.18a–e, every Admin placeholder is replaced. |

**Milestone check after 7.6:** the whole Client journey can be clicked through on a phone. ✅ Passed 19 Nov 2026 at 390px: profile → Service → Configure → Brief → Review → sign up and verify → back to Review → submit → confirmation, with the draft kept throughout and one Request on a double tap.  
**Milestone check after 7.13:** the full Request-to-Ready-to-Start loop can be clicked through for both actors. ✅ **Passed 20 Nov 2026** on Bloom & Co at 390px, alternating Ada (Creative) and Kemi (Client) in one browser: Request Changes → Client question → Creative reply → Accept Changes → Accept Terms → payment instructions → payment declared → amount confirmed → Ready to Start → Start Project → the Client sees the Project.

---

## Phase 8: Supabase backend foundation

**Delivery (approved 4 Dec 2026):** local Supabase (Docker Desktop plus the Supabase CLI as a dev dependency), in five parts, each with migrations, RLS, pgTAP tests (`pnpm db:test`) and its own review and commit.

| Part | Scope | Status |
|---|---|---|
| 8a | Identity: profiles synced from `auth.users`, Creative profile (public) and commercial defaults (private), disciplines, links, payment methods, `admin_users` and `is_admin()`, categories, reserved usernames, username redirects (D-047) with `change_username()` | ✅ Done 4 Dec 2026. Migration applies cleanly on local Supabase (Postgres 17); 25 pgTAP tests pass; `supabase db lint` clean; RLS on every table; anon can't call `change_username` or `is_admin`. Deferred: `phone_verifications` (Phase 9, with Termii), a foreign key and ownership check on `selected_free_service_id` (8b, with services). Categories seed only placeholders until Q6. |
| 8b | Services and Briefs: Services with packages, deliverables, add-ons, option groups, quantity rules, dependencies, delivery options, charges, work samples and payment-method links; Brief sections, questions, choices and visual examples; unpublished changes for live Services (D-042); free-Service ownership | ✅ Done 10 Dec 2026. Live data in tables, unpublished changes as one private saved copy (owner's choice, 10 Dec). 36 new pgTAP tests (61 in all) pass; `supabase db lint` clean; RLS on all 28 tables. Public reads only for Published/Unavailable, unmoderated Services of active Creatives; Service payment methods stay private (PAY-003). Creatives edit children only while a Draft; live Services can only be reordered in place. Lifecycle, moderation and publish time are column-locked: publishing (with capacity, 8d) runs in Server Actions (8e). Terms get one new version per set of terms that goes public, not one per autosave. Deferred: asset references for images (8d), publish/archive/apply-changes functions and history-based delete blocking (8c/8e). |
| 8c-1 | Drafts (D-049), Requests and snapshots, proposals, agreement, terms acceptance, clarification notes; server-only transactional functions (D-048) | ✅ Done 10 Dec 2026. One draft row per Client and Service, Guests included; drafts only for public Services. Requests keep their snapshots and identity unchanged after submission, and history (Requests, proposals, agreements, terms acceptances, responses) can't be edited or deleted. Eleven server-only functions (submit, accept, propose, ask, reply, discuss, accept/reject proposal, accept final terms, decline/withdraw) each run as one transaction and re-check actor, active account, status, currency and expiry; submit is idempotent per Client and key, including simultaneous submits. Commitment is calculated in the database (half-up, D-012); status after agreement is derived (D-002, D-028). 49 new pgTAP tests (110 in all); `supabase db lint` clean; RLS on all 34 tables. Deferred: response attachments and audit/notification events (8d), guest draft merge on sign-in (Phase 9), account deletion with Request history (needs its own decision). |
| 8c-2 | Payment declarations, confirmations and corrections, derived payment status, Projects (Start and Close) | ✅ Done 10 Dec 2026. Declarations snapshot the Creative's payment method; only the Creative confirms the amount actually received (may differ, above zero, once per declaration, or without a declaration); Not received needs a note; corrections are negative, reasoned, can't exceed the confirmed total and are before Project Start only. Status is derived per D-028. Start Project is Creative-only, idempotent, blocked while the Client is suspended, and revalidates the confirmed total from the records themselves; it captures the payment summary and closes the Request. Close Project is Creative-only, Active to Completed. Records and Projects can't be edited or deleted. Domain fix: marking a payment Not received while a proposal is open now keeps the Request with the Client (D-027, D-030). 43 new pgTAP tests (153 in all); `supabase db lint` clean; RLS on all 38 tables; a Vitest check keeps Paystack out of Project payment tables. Deferred: proof-of-payment asset links (8d). |
| 8d-1 | Subscriptions, capacity prices, billing events, capacity enforcement | ✅ Done 10 Dec 2026. Every Creative gets a free single-slot subscription automatically. The D-001 prices are stored as 20 effective-dated records (both discount points kept) that can't be rewritten or deleted (D-046); a Vitest check keeps them equal to the domain table. Paystack billing events are append-only and a retried webhook is recorded once. The database blocks any Service from taking a slot beyond the Creative's effective capacity (Active or past-due grace keeps paid capacity, otherwise one slot), with publishes serialised per Creative. Subscriptions and billing are written only by the server. 31 new pgTAP tests (184 in all); `supabase db lint` clean; RLS on all 41 tables. Deferred to Phase 11 (Paystack): webhook handling, moving excess Services to Subscription Inactive on downgrade or expiry (Creative's choice or D-016), and free-Service eligibility. |
| 8d-2 | Notifications, email preferences (D-043), email delivery jobs, assets, audit, analytics | ✅ Done 10 Dec 2026. File records (R2 holds the bytes) enforce the D-018 allowlist, 25 MB limit, images-only for public files and SVG only for a Creative's Service images; only the scan result can change. Files link directly where they're used (owner's choice): profile images, Service covers, work samples and visual examples replace the placeholder URL columns; Brief files, clarification attachments (D-009) and payment proof link through append-only records written by the Request functions. Every link checks the file is the right person's, uploaded for that purpose, and not blocked. Private files are visible only to their owner, the two people on the Request and Admins; public files only once used on a public profile or Service. Notifications are read and marked read by their owner only; email is on per event unless turned off (D-043); email jobs and analytics are server-only; the audit log is append-only and Admin-readable. Fixed on the way: the database now accepts the Windows ZIP type the app already allowed, with a Vitest check keeping both lists equal. 37 new pgTAP tests (221 in all); `supabase db lint` clean; RLS on all 49 tables. |
| 8e-1 | Supabase connection, generated types, local seed, public pages on Supabase; Start rule (D-050) | ✅ Done 11 Dec 2026. Split around sign-in (owner's choice, 10 Dec): 8e-1 now, Phase 9 next, then 8e-2. Added `@supabase/supabase-js` 2.120.0 (owner-approved; the approved `@supabase/ssr` is added with sign-in in Phase 9, when it is first used); database types are generated into `src/types/database.ts` (`pnpm db:types`). `supabase/seed.sql` is generated from the fixtures with fixed UUIDs (`pnpm db:seed`, owner's choice) and a Vitest file snapshot fails if it goes stale; pgTAP files start from an empty database and the seed comes back on rollback. With `DATA_SOURCE=supabase`, the public profile and the Service pages from Service detail to Submitted read from Supabase through the anon key, so row level security decides what a visitor sees; everything else stays on fixtures. Public pages now get the Creative and their account status from one lookup (`getPublicByUsername`) instead of reading the private account record, and a "use my default" commitment comes from a new public function limited to public Creatives. An integration test (runs when local Supabase is configured) checks every public Service read from the database equals its fixture, with payment methods hidden from visitors (PAY-003). D-050: Start Project waits until every declared payment is answered, and the Creative can still confirm or mark it at Ready to Start; enforced in the domain and the database. 234 pgTAP tests (13 new), `supabase db lint` clean, RLS on all 49 tables; checked in the browser on Supabase (`/ada`, a Service page and Configure carry database ids). |
| 8e-1b | Maintainability cleanup: shared components and helpers in place of copies | ✅ Done 21 Dec 2026 (`f23fd95`). Behaviour-preserving. New shared pieces: `SearchInput`, `Callout`, `FactList`, `ControlledField`, `PercentInput`, `ReorderControls`, `StatTile` and `OptionSelect` in `components/ui`; `lib/collections`, `lib/id`, `lib/site`, `formatAmount`/`plural`/option lists in `lib/format`, keyed local stores, `Participant`. The Service builder is split into `features/services/builder/` (one file per section, one list editor for every add/move/remove list); the seven Admin lists share `admin-list.tsx`; the Request details share `DetailLayout`, `RequestSidePanel` and `useRequestCommand`; profile forms share their fields; server loaders share `load-helpers.ts`; database row codecs live in `lib/db/codecs.ts` (seed unchanged). 388 tests, build, and 38 routes checked on a preview build. |
| 8e-2 | After Phase 9 sign-in: personal reads as the signed-in person, every action as a checked Server Action, the security gates below. Split into five parts (D-055). | ✅ Done 23 Dec 2026: all five parts below. |
| 8e-2a | Creative onboarding, profile management and settings on Supabase | ✅ Done 22 Dec 2026 (`f68b71b`, D-055). Migration `20261222000003_creative_profile_writes.sql`: `become_creative` creates the Creative profile, commercial defaults, disciplines, links and payment methods in one step (service role only, the person taken from the verified session; a username taken in the meantime returns the person to the identity step); `set_creative_disciplines`, `set_creative_links` and `set_creative_payment_methods` replace each list as the signed-in Creative, so row level security still applies; `note_action_rate` counts calls per network address. `features/creative-profile/profile-actions.ts` holds the Server Actions: finish onboarding, save each profile section, save payment methods, change password (current password checked first, other devices signed out). With Supabase, profile, availability, links, business preferences and payment methods save to the server and the page reads them again; in sample-data mode they stay simulated in the browser. Payment methods are read with the signed-in session, so only their owner sees them. Username checks are limited to 60 per 10 minutes per network (owner-approved) and use the database rule. Still simulated: email notification switches and the free-Service choice (8e-2d), Services (8e-2b), and a Client seeing payment instructions (8e-2c). Quality review: checking the current password is a sign-in from the server, so it is limited to 5 checks per account per 15 minutes (owner-approved); removing a payment method that Services use clears it from them, as the remove dialog says; clean-up of rate-limit records added to Phase 14. Checked: 37 new pgTAP tests (359 in all), `supabase db lint` clean, and a 30-step browser run on local Supabase (sign-up, email and phone, check limit, username taken mid-way, onboarding saved, profile, availability, business preferences, two payment methods, wrong and right current password, the password-check limit, sign-in with the new password). |
| 8e-2b | Services and the Service builder: save, publish, archive, live edits (D-042), capacity | ✅ Done 22 Dec 2026 (`9924340`, D-056, extends D-042: every Service has one private working copy; the Service tables are written only at Publish or Publish changes). Migration `20261223000001_service_writes.sql`: `create_service_draft`, `save_service_working_copy` and `set_service_order` run as the Creative, so row level security applies. `publish_service`, `apply_service_changes` and `set_service_lifecycle` run on the server only (service role), with the Creative taken from the verified session; they refuse Services that belong to someone else or that Modgeto disabled, and report capacity and link-address clashes. `write_service_content` refuses any row for another Service. `lib/db/service-rows.ts` maps a Service to database rows for both the seed and publishing. `features/services/service-actions.ts` holds the Server Actions: create, duplicate, autosave, discard, publish, publish changes, unpublish, pause, resume, archive, restore and reorder. Publishing checks the same rules the Builder shows. With Supabase the Services list, Builder, Create Service and profile order read and save real Services; sample-data mode stays simulated. Still to come: deleting a Draft has no screen yet; the Subscription screen stays simulated until 8e-2d. Quality review: Server Actions run one at a time per page and publishing cancels a waiting autosave, so an autosave can't undo a publish; composite keys tie every row and payment method to the same Creative; the working copy is capped at 1 MB; limiting how many Drafts can be created is added to Phase 14. Checked: 40 new pgTAP tests (399 in all), `supabase db lint` clean, and a 24-step browser run on local Supabase: Draft autosave and name; publish; a live edit kept private until Publish changes; discard; Create Service; pause and resume; restore from archive; duplicate with new ids; reorder; and signed-out access. |
| 8e-2c | Requests and Projects: real Submit, every Request action as a checked Server Action, payment methods only at the payment stage (PAY-003), Start and Close Project. Split in two (D-057). | |
| 8e-2c-1 | Real Submit, Request and Project reads, sample Requests in the local seed, payment methods only at the payment stage (PAY-003) | ✅ Done 23 Dec 2026 (`77e0c61`, D-057). `features/requests/submit-actions.ts`: Submit sends only the Client's choices and answers; the server reloads the live Service, checks it takes Requests and the Client is verified, prices the selection and builds every snapshot, then stores the Request with `submit_request` (same key, same Request). Only answers to the Service's own questions are kept. Brief file questions say uploads open soon and are optional until Phase 10 (owner's choice). Migration `20261223000002_request_payment_methods.sql`: `request_payment_methods` gives a Request's Client the active methods its Service offers, only at the payment stage. `lib/db/request-rows.ts` maps Requests and Projects to rows and back (money in JSON as `{"$minor"}`, `lib/db/json-money.ts`); Requests and Projects are read as the signed-in person, each table read once per list. The local seed now has the 15 sample Requests and 2 Projects, and new references follow them. Screens use the real time with real accounts. Still simulated in the browser until 8e-2c-2: every Request, payment and Project action. Quality review: Submit kept any answer key the browser sent; now only the Brief's own questions (fixed and tested). Checked: 10 new pgTAP tests (409 in all), a round-trip test for every sample Request, file-question tests, the Supabase integration tests, and a 21-step browser run on local Supabase (Client and Creative lists and details, payment instructions present only at the payment stage and absent from the page source otherwise, someone else's Request not found, Projects, the Brief file note, Submit with the server's price, draft removed, terms acknowledgement). |
| 8e-2c-2 | Every Request, payment and Project action as a checked Server Action (accept, propose, clarify, accept or reject a proposal, accept terms, declare and confirm payments, corrections, Start and Close Project, decline and withdraw) | ✅ Done 23 Dec 2026 (D-057), commit `3f32051`. `features/requests/command-actions.ts`: each action takes the person from the verified session, loads the stored Request as them, checks they are its Creative or Client, runs the domain rules for a clear answer, then calls the database function (which locks the Request and checks again). Proposal totals and commitments are computed on the server; input is bounded by `lib/schemas/commands.ts`. Close Project checks the Project is the Creative's. With real accounts the screens wait for the server and reload, and nothing is kept in the browser; sample-data mode keeps the simulation. Migration `20261223000003_counterpart_names.sql`: `counterpart_names` gives names only (never contact details) for people who share a Request, so both sides see real names. Quality review: `declare_payment` accepted any active method of the Creative; it now requires a method the Service offers, as the Client is shown (migration `20261223000004_declare_offered_methods.sql`, tested). Still to come: the other person isn't told yet (in-app and email notifications are Phase 11). Checked: 8 new pgTAP tests (417 in all), command schema tests, and a 21-step browser run on local Supabase as Ada, Kemi and Daniel: accept, Request Changes with server-computed totals, confirm a payment, Start Project, Close Project, accept changes, accept terms, declare a payment, reply to a question, withdraw, real names on both sides, and no browser copies; the 8e-2c-1 run passes again. |
| 8e-2d | Client home, notifications, Client account, Subscription (real plan; changes off until Paystack, D-055) | ✅ Done 23 Dec 2026 (D-058), commit `ab61656`. `features/auth/account-actions.ts`: a Client's name, email switches, marking notifications read and the Creative's free Service, each taking the person from the verified session and writing through it, so row level security limits it to their own rows; the free Service must be their own and count toward capacity, and only the switch ids in `features/notifications/email-events.ts` are accepted. Notifications, email switches and billing history are read from the database; the header bells count stored unread notifications (they showed none with real accounts before). Subscription shows the real plan and history with capacity changes off (D-055). The local seed adds sample notifications and billing history. Still to come: nothing creates notifications until Phase 11. Checked: 3 new pgTAP tests (420 in all), email switch tests, and a 20-step browser run on local Supabase as Kemi and Ada: real Client home, bell counts, own notifications only, Mark all as read, opening one marks it read, email switches saved and kept, name saved, Subscription with changes off and real history, free Service saved. |
| 8e-2e | Admin reads and actions, with `is_admin()` checked on every page and action | ✅ Done 23 Dec 2026 (D-059), commit `eb6efee`. Migration `20261223000005_admin_actions.sql`: `admin_set_account_status`, `admin_set_service_moderation` and `admin_category_command` run on the server only (service role) with the Admin taken from the verified session; each checks `admin_users` again, keeps to the domain rules (reason required, no suspending yourself or another Admin, categories never deleted, one category always available) and writes the audit event in the same transaction. `admin_user_ids` tells only Admins who the Admins are. A suspended Creative can't publish, even by a direct database call. `features/admin/admin-actions.ts` calls them; every Admin loader checks the viewer is an Admin itself, and Admin reads go through the Admin's session. Suspended accounts are read-only with a notice in both workspaces; profile, payment method, Service and name changes are refused with that notice. Checked: 34 new pgTAP tests (454 in all) and a 20-step browser run on local Supabase: a non-Admin gets Not Found, real overview and users, no suspending yourself, suspend and restore with audit, disable and restore a Service with its lifecycle kept, create, move, disable and duplicate-check categories, the audit log, the suspended notice, a suspended person's change refused with a clear message, Requests still readable; the 8e-2c-1, 8e-2c-2 and 8e-2d runs pass again. |


- [ ] Migrations following the doc 03 §03Q boundaries: BIGINT money, JSONB snapshots, and unique constraints (username, `(creative_id, slug)`, `projects.request_id`).
- [ ] RLS policies from doc 03 §77. Authorization is still validated on the server in every action.
- [ ] An `admin_users` table with no UI path to becoming an Admin (D-019).
- [ ] Seed data: categories, `capacity_prices` (D-001, effective-dated), and the reserved usernames.
- [ ] Generated database types and a Supabase repository implementation that replaces the fixture one.
- [ ] Server Actions: Zod validation, then domain guards, then the database write, then the audit event.
- [ ] Postgres functions for the transactional operations: submit Request (with an idempotency key and all snapshots), accept proposal, confirm payment, and Start Project (idempotent, one Project per Request).
- [ ] Integration tests against a local Supabase instance.
- [x] **Security gate (from the 7.13 quality review):** payment methods reach the Client only from the server, and only when the stored Request is at the payment stage (PAY-003). In the fixture phase the Client Request page receives the Service's methods up front and hides them until then; that must not ship. Covered by an authorization test. Done in 8e-2c-1.
- [x] **Security gate:** every Request command runs as a Server Action that loads the Request and checks the caller is its Creative or Client before `applyCreativeCommand` / `applyClientCommand`; the fixture phase runs them in the browser. Done in 8e-2c-2.
- [ ] Rate limiting on Server Actions that read by user input (e.g. `checkUsername`), alongside Phase 9 auth limits.
- [x] **Security gate (from the 9a quality review):** Admin pages and Admin actions check `is_admin()` on the server themselves. In 9a only the Admin layout checks, which is enough while Admin data is fixtures but not once it is real (layouts are not re-run on every navigation). Done in 8e-2e.

## Phase 9: Authentication and verification

Split in three (D-052). Real sign-in runs with `DATA_SOURCE=supabase`; sample-data mode keeps the simulated sign-in.

| Part | Scope | Status |
|---|---|---|
| 9a | Email/password sign-up and sign-in with Supabase Auth, email verification, forgot and reset password, sign-out, route protection (Next 16 `proxy`), return to the interrupted page, the signed-in viewer | ✅ Done 21 Dec 2026 (`e6a522a`). Added `@supabase/ssr` 0.12.7 (approved). `src/proxy.ts` refreshes the session cookie and sends signed-out visitors of `/app` and `/admin` to sign in with `next`; `getViewer()` checks the session again on the server and reads the person's own profile, Creative profile and Admin flag through row level security. Server Actions in `features/auth/actions.ts` re-validate every input with the form schemas; sign-up and password reset give the same reply whether or not the email has an account. Emailed links (Modgeto templates in `supabase/templates/`) go through `/auth/confirm`, last 24 hours and work once (D-041); a reset signs out every session. The session cookie is `httpOnly` (the browser never reads it) and `Secure` over HTTPS (quality review, owner-approved). Workspace layouts stream behind `Suspense` so they render per request. The dev server no longer logs Server Action arguments (passwords). Checked end to end on local Supabase, in dev and in a production build: 28 steps from sign-up to reset, including a reused link and a non-Admin at `/admin`. Brevo as Supabase's SMTP is a hosted-project setting (manual, before launch). |
| 9b | Termii phone OTP: E.164 normalization, expiry, attempt limits, resend cooldown, and rate limiting. A provider failure never marks the phone as verified. | ✅ Done 22 Dec 2026 (`12ee8b4`, D-053). Codes go by Termii voice call (Voice Token and Verify Token; no CAC needed) or by text later, chosen by `PHONE_CODE_CHANNEL`; local runs print codes in the terminal. Migration `20261222000001_phone_verification.sql`: `phone_verifications` (hash or Termii reference only), with `issue_phone_code`, `attach_phone_code`, `fail_phone_code`, `open_phone_code` and `answer_phone_code` callable only by the service role. They apply the D-041 expiry, 5 tries and 60-second wait, and the D-053 limits (number 5/hour and 10/day, account 10/day, network 20/hour). The account becomes active once email and phone are both verified. `features/auth/phone-actions.ts` (Server Actions) and `phone-delivery.ts` (Termii). Verify phone shows the number, a call-again countdown and in-place number correction. `getViewer()` and sign-in send unverified phones to Verify phone and back (the proxy passes the page path). `PHONE_CODE_COUNTRIES` limits numbers to +234 for now, with a clear message at sign-up and on Verify phone. Screen readers hear when a code is on its way, and focus moves to the code boxes after a number change (quality review). Checked: 53 new pgTAP tests (287 in all), Termii request shapes and verdicts in Vitest, and a 28-step end-to-end run on local Supabase (log mode) in dev and a production build, plus the simulated flow in sample-data mode. Live Termii voice test on 22 Dec 2026 (local app, owner's Nigerian number): the call came through, the right code verified and activated the account, and wrong codes each used one try. |
| 9c | Guest drafts via anonymous sign-in (D-024): convert the user on sign-up, and merge the draft into the account on sign-in. | ✅ Done 22 Dec 2026 (`c366c26`, D-054, amends D-024: sign-up moves the drafts instead of keeping the Guest's ID). Migration `20261222000002_guest_drafts.sql`: `move_guest_drafts` (at sign-in or an email link a Guest draft replaces the account's draft for the same Service; at sign-up only into the account just created, replacing nothing) and `note_guest_start` (30 Guest starts an hour per network address), both callable only by the service role. `features/requests/draft-actions.ts` loads, saves and deletes drafts as the person; the first save starts a Guest session, so browsing creates nothing. `draft-store.ts` keeps this browser's copy, saves each change to the server a moment later and takes the server's copy when a step opens; sign-out clears the copies here. Sign-up, sign-in and emailed links move the Guest's drafts (`features/auth/guest-drafts.ts`, ids from verified sessions) and remove the Guest. A change that couldn't be saved is kept in the browser and sent again. Review reads the real account with Supabase and points signed-in people to the step still missing (Verify phone or email). Local Supabase allows anonymous sign-in. Quality review: a repeated sign-up with someone's unconfirmed email returns their account, so sign-up moves were limited to the account just created (fixed and tested). Checked: 35 new pgTAP tests (322 in all; Guests can write only their own drafts), draft shape tests in Vitest, and a 30-step browser run on local Supabase (Guest choice, sign-up, email link in a fresh browser, phone, back to Review; sign-in replacing the account draft; email link as a Guest; sign-out). Submitting stays simulated until 8e-2. |

## Phase 10: Files (Cloudflare R2)

| Part | Scope | Status |
| --- | --- | --- |
| 10a | Public images: Creative profile image, Service cover, work samples, Brief visual examples | ✅ Done 23 Dec 2026 (D-060), commit `bf06c23`. Migration `20261223000006_public_images.sql`: `create_upload` and `finish_upload` run on the server only (service role, person from the verified session; public images only for active Creatives); a public image can be used only once checked; publishing writes the cover; a refused publish now says why (an unusable image or a suspended account was reported as "no capacity"). `lib/files/storage.ts` talks to R2's S3 API with `aws4fetch`; `features/files/image-actions.ts` gives a 10-minute upload link signed for the exact type and size into the private bucket, then checks size, type and first bytes before copying to the public bucket, or blocks and deletes it. `ImageField` replaces the simulated cover upload in the Builder and adds the profile image and visual-example images. Addresses are built on the server from file ids. Local storage: `pnpm files:start` (SeaweedFS in Docker; MinIO no longer publishes images). Quality review: image controls all read as "Choose image" to screen readers; each now names its field (fixed). Checked: 27 new pgTAP tests (481 in all), unit tests for file rules and image addresses, and a 21-step browser run on local Supabase and storage (profile image saved, checked and public; a fake PNG refused, blocked and never public; remove; cover kept in the working copy, published, shown on the Service page and card; visual-example image published and shown in the Client Brief). |
| 10b | Private files: Brief uploads, clarification attachments, payment evidence, time-limited downloads | ✅ Done 23 Dec 2026 (D-061), commit `43e5d99`. Migration `20261223000007_private_files.sql`: `create_upload` lets Guests upload Brief files only and refuses suspended accounts; moving a Guest's drafts also moves their files. `features/files/file-actions.ts` uploads to the private bucket (`files/<id>`) and checks size, type and first bytes; fake files are blocked and deleted. Limits: 60 uploads an hour per account; Guests 20 each and 60 per network. `/api/files/[assetId]` gives a 5-minute download link (attachment, never cached) only to the owner, the Request's two people and Admins, and only once the file is clean. Brief file questions work again with their own Required setting; Clients can attach files to replies and add proof of payment; both people see file names, size and Processing. Tests: 18 pgTAP (499 in all), unit tests for file rules and file ids, browser checks for upload, fake-file refusal, download permissions, reply attachments, proof of payment and Guest uploads moving at sign-up. |
| 10c | Virus scanning with our own ClamAV scanner; files show as processing until clear | ✅ Done 23 Dec 2026 (D-062), commit `c64d43a`. `workers/scanner/`: ClamAV plus a worker in one container, run as a Vercel Daemon (`vercel.json`, one 2 GB instance); `pnpm scanner:start` runs the same image locally. Migration `20261223000008_file_scanning.sql`: a claimable scan queue, verdicts (clean, virus, uncheckable, not as named, missing) that can't be undone, and removal of private files unused for 7 days. Private uploads now land in `incoming/` and are copied to `files/` after their checks, so what is scanned is what is served. The scanner repeats the type check, blocks password-protected and over-limit files, and deletes blocked files' contents. Only the uploader sees why a file was blocked, on the Request and in the Brief. Fixed: always-shown Brief file questions now show earlier uploads when the Client returns. Dependabot watches the scanner's image and lockfile. Tests: 33 pgTAP (532 in all), unit tests for ClamAV replies, browser checks with the real scanner (clean file cleared, EICAR test file blocked, locked ZIP blocked, missing upload, unused file removed, uploader-only reasons). |

- [ ] Before launch (manual, D-060): R2 buckets, public custom domain with `X-Content-Type-Options: nosniff`, private-bucket CORS for PUT from the site only, `incoming/` lifecycle rule (1 day), scoped API token; check R2 enforces the signed size.
- [ ] Delete public images no longer used by any profile or Service (they stay reachable at their address until then).
- [ ] SVG for public images (D-018): off until it can be cleaned of scripts (owner confirmed, D-060).
- [ ] Before launch (manual, D-061): `files/` objects stay private; no public access on the private bucket. Downloads are redirects, so the private bucket needs no CORS for GET.
- [x] Phase 10c (D-061): repeat the type check before marking clean, block records with no object, delete unlinked private files after 7 days (Draft files count as in use). Done in D-062.
- [ ] Before launch (manual, D-062): set the scanner daemon's region to the Supabase region (starts as `iad1`); check the Vercel plan's daemon quotas cover one always-on 2 GB instance; watch its logs after the first production deployment. The `incoming/` lifecycle rule now also covers private uploads.

## Phase 11: Notifications, email, audit, and analytics

| Part | Scope | Status |
| --- | --- | --- |
| 11a | In-app notifications for every NOT-002 event, queued emails that respect each switch, audit and analytics events, all raised by the database | ✅ Done 23 Dec 2026 (D-063), commit `6e1804f`. Migration `20261223000009_domain_events.sql`: triggers on Requests, proposals, agreements, responses, payments and Projects write the other person's notification, queue its email in `email_delivery_jobs` unless that switch is off, and write audit and analytics events in the same transaction; a failed notification never undoes the change. New Client email switch for a Creative's questions and replies; the payment switch also covers payments not received. Analytics hold ids and amounts, never Brief content. The local seed raises nothing. Tests: 45 pgTAP (577 in all), a test that every switch used is one people can turn off, and a 17-step browser run on local Supabase (accept, Request Changes, confirm a payment with its email turned off, Ready to Start for both, Start Project, the Client reading and opening them, audit and analytics rows). |
| 11b | Brevo sends the queued emails; templates in the code in the doc 09 voice; retries | To do |

- [x] Domain events write in-app notifications and `email_delivery_jobs` for every NOT-002 event. Done in 11a.
- [ ] Brevo templates written in the doc 09 voice (11b).
- [ ] A retry schedule (11b). An email failure never rolls back the business action.
- [x] `audit_events` (append-only) and `analytics_events` (D-025), with no private Brief content. Done in 11a.
- [ ] Page-view analytics (profile and Service views, configuration and Brief started): need a rate-limited public write path (D-063).

## Phase 12: Paystack subscriptions

- [ ] Up to 18 paid plans (capacity × market). Market is set at the first upgrade (D-014).
- [ ] Checkout initialization, then a signed and idempotent webhook, then capacity activation. Returning from the browser alone never activates anything.
- [ ] Upgrade, downgrade scheduling, past due with the 7-day grace period, expiry with D-016 deactivation, and renewal with reactivation.
- [ ] Platform billing records stay fully separate from Project payment records.

## Phase 13: Admin wiring

- [x] Search; suspend and restore accounts; disable and restore Services (reason plus confirmation plus audit). Done in 8e-2e.
- [ ] Category management (done in 8e-2e) and effective-dated capacity pricing changes (still to do; the pricing screen is read-only).
- [x] Read-only Request and Project inspection. Admins get no participant actions and no impersonation. Done in 8e-2e.

## Phase 14: QA and hardening

- [ ] Release criteria RC-001 to RC-011, run end to end.
- [ ] A full Creative and Client journey on real mobile browsers.
- [ ] Historical-integrity tests (RC-009): edits to a Service, price, Brief, terms, or subscription never change existing Requests or Projects.
- [ ] Every PRD §29 edge case.
- [ ] WCAG 2.2 AA audit (axe plus keyboard plus screen reader) and an OWASP-aligned security review.
- [ ] Copy audit against doc 09: no banned terms, and correct external-payment language.
- [ ] Delete phone-code records (`phone_verifications`, which hold network addresses) 30 days after they are created, on a schedule (D-053).
- [ ] Cloudflare Turnstile on Guest starts, and delete Guest accounts with their drafts 30 days after last use, with `guest_starts` records (D-054).
- [ ] Delete `action_rate_hits` records (network addresses) once their limit window has passed, on a schedule (8e-2a).
- [ ] Limit how fast a Creative can create Service Drafts (each Draft's working copy can hold up to 1 MB) (8e-2b).
- [ ] Decide and add a limit on how many Requests one Client can submit in an hour (8e-2c-1).
- [ ] Decide and add a limit on clarification and proposal messages per Request per hour (8e-2c-2).
- [ ] Admin 404 for non-Admins is served with HTTP 200, because the check runs inside a streamed layout; make it a real 404 before launch (8e-2e quality review).
- [ ] Phase 11: tighten the `notifications.href` check so a link can't start with `/\` (browsers read it as another site); only the server writes notifications, so nothing can use it today (8e-2d quality review).

## Phase 15: Launch

- [ ] Vercel production and preview environments, secrets, domains, HTTPS.
- [ ] Hosted Supabase: allow anonymous sign-ins, and raise the anonymous and sign-in/sign-up rate limits, which see the server's address because the server calls Supabase Auth (D-054).
- [ ] `/dev` locked down in production.
- [ ] Error monitoring, and backups and restore checks.

---

## Open questions (rule on these in the decisions log before the phase listed)

| # | Question | Blocks |
|---|---|---|
| ~~Q1~~ | Resolved: D-027 (clarification loops). | — |
| ~~Q2~~ | Resolved: D-028 (payment status derivation, Not received). | — |
| ~~Q3~~ | Resolved: D-029 (charges apply after discount). | — |
| ~~Q4~~ | Resolved: D-030 (changes affecting Ready to Start). | — |
| ~~Q5~~ | ~~Please confirm where the ➕ screens go in the Phase 7 order.~~ Resolved: approved as listed, recorded as D-026. | — |
| Q6 | What is the launch list of Service categories? | Phase 3 seed |
| Q7 | What fields does each payment-method type have (Bank, PayPal, Mobile Money, Custom)? | Phase 6 |
| ~~Q8~~ | Resolved: D-060 (our own ClamAV scanner, Phase 10c). | — |
| ~~Q9~~ | Resolved: D-047 (old usernames redirect for 12 months and can't be claimed meanwhile). | — |
| Q10 | What is the retention and anonymisation policy for account deletion (AUTH-008)? | Phase 14 (moved from Phase 9 by D-052) |
| ~~Q11~~ | Resolved: D-045 (read-only Platform Settings). | — |
| Q12 | Should we add Playwright for end-to-end tests? It isn't in the locked stack. | Phase 14 |
| ~~Q13~~ | Resolved: D-035 (Request status after a rejected proposal). | — |
| ~~Q14~~ | Resolved: D-036 (valid scope = at least one deliverable; Custom Quote exempt). | — |
| ~~Q15~~ | Resolved: D-043 (email switch per event; in-app always on). | — |
