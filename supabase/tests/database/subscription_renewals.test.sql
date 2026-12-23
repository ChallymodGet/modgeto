-- Phase 12b (D-066): renewals, past due, retries, reminders, expiry, scheduled
-- downgrades and cancellation with the D-016 fallback. Time is moved by
-- editing the stored dates. Run with `pnpm db:test` (local Supabase).
begin;
create extension if not exists pgtap with schema extensions;
truncate auth.users, public.service_categories cascade;
select plan(55);

insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at, is_anonymous)
values
  ('00000000-0000-0000-0000-0000000000a1', 'ada@example.com', '{"full_name":"Ada Okafor"}', now(), false),
  ('00000000-0000-0000-0000-0000000000c1', 'tunde@example.com', '{"full_name":"Tunde Bakare"}', now(), false),
  ('00000000-0000-0000-0000-0000000000d1', 'dami@example.com', '{"full_name":"Dami Ade"}', now(), false);
update public.profiles set account_status = 'ACTIVE';
insert into public.creative_profiles (user_id, username, display_name, professional_title, introduction)
values
  ('00000000-0000-0000-0000-0000000000a1', 'ada', 'Ada Okafor', 'Designer', 'Hello'),
  ('00000000-0000-0000-0000-0000000000c1', 'tunde', 'Tunde Bakare', 'Developer', 'Hi'),
  ('00000000-0000-0000-0000-0000000000d1', 'dami', 'Dami Ade', 'Writer', 'Hey');

-- Services s1 (earliest) to s4 (latest) for Ada, t1 to t3 for Tunde, one for Dami.
create function pg_temp.id(n text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-00000000' || lpad(n, 4, '0'))::uuid;
$$;
create function pg_temp.u(n text) returns uuid language sql as $$
  select ('00000000-0000-0000-0000-0000000000' || n)::uuid;
$$;
insert into public.services (id, creative_id, name, slug, currency, pricing_mode, base_amount_minor,
                             lifecycle, published_at, terms_content)
values
  (pg_temp.id('1001'), pg_temp.u('a1'), 'Logo', 'logo', 'NGN', 'FIXED', 100, 'DRAFT', now() - interval '40 days', 'T'),
  (pg_temp.id('1002'), pg_temp.u('a1'), 'Brand', 'brand', 'NGN', 'FIXED', 100, 'DRAFT', now() - interval '30 days', 'T'),
  (pg_temp.id('1003'), pg_temp.u('a1'), 'Web', 'web', 'NGN', 'FIXED', 100, 'DRAFT', now() - interval '20 days', 'T'),
  (pg_temp.id('1004'), pg_temp.u('a1'), 'Motion', 'motion', 'NGN', 'FIXED', 100, 'DRAFT', now() - interval '10 days', 'T'),
  (pg_temp.id('2001'), pg_temp.u('c1'), 'Apps', 'apps', 'NGN', 'FIXED', 100, 'DRAFT', now() - interval '30 days', 'T'),
  (pg_temp.id('2002'), pg_temp.u('c1'), 'Sites', 'sites', 'NGN', 'FIXED', 100, 'DRAFT', now() - interval '20 days', 'T'),
  (pg_temp.id('2003'), pg_temp.u('c1'), 'APIs', 'apis', 'NGN', 'FIXED', 100, 'DRAFT', now() - interval '10 days', 'T'),
  (pg_temp.id('3001'), pg_temp.u('d1'), 'Copy', 'copy', 'NGN', 'FIXED', 100, 'DRAFT', now() - interval '10 days', 'T');

-- Paid subscriptions as Paystack would have left them, with saved cards.
update public.creative_subscriptions set status = 'ACTIVE', market = 'NG', published_service_limit = 4,
  current_period_start = now() + interval '1 day' - interval '1 month', current_period_end = now() + interval '1 day',
  card_brand = 'visa', card_last4 = '4081', card_expires = '12/2030'
 where creative_id = pg_temp.u('a1');
update public.creative_subscriptions set status = 'ACTIVE', market = 'NG', published_service_limit = 3,
  current_period_start = now() + interval '1 day' - interval '1 month', current_period_end = now() + interval '1 day'
 where creative_id = pg_temp.u('c1');
update public.creative_subscriptions set status = 'ACTIVE', market = 'NG', published_service_limit = 2,
  current_period_start = now() - interval '1 month', current_period_end = now() - interval '1 minute'
 where creative_id = pg_temp.u('d1');
update public.services set lifecycle = 'PUBLISHED';
insert into public.subscription_payment_authorizations (subscription_id, authorization_code, customer_email)
select id, 'AUTH_' || left(replace(creative_id::text, '-', ''), 10), 'x@example.com'
  from public.creative_subscriptions where creative_id in (pg_temp.u('a1'), pg_temp.u('c1'), pg_temp.u('d1'));
-- Ada's free Service is Web (s3).
update public.creative_profiles set selected_free_service_id = pg_temp.id('1003') where user_id = pg_temp.u('a1');

create function pg_temp.sub(u text) returns text language sql as $$
  select status || '/' || published_service_limit || '/' || coalesce(scheduled_service_limit::text, '-')
  from public.creative_subscriptions where creative_id = pg_temp.u(u);
$$;
create function pg_temp.live(u text) returns text language sql as $$
  select string_agg(name, ',' order by published_at) from public.services
   where creative_id = pg_temp.u(u) and lifecycle in ('PUBLISHED', 'UNAVAILABLE');
$$;
create function pg_temp.end_period(u text) returns void language sql as $$
  update public.creative_subscriptions
     set current_period_start = now() - interval '1 month' - interval '1 minute',
         current_period_end = now() - interval '1 minute'
   where creative_id = pg_temp.u(u);
$$;
create function pg_temp.work() returns setof text language sql as $$
  select kind || ':' || amount_minor from public.claim_billing_work();
$$;
create function pg_temp.pending(u text) returns text language sql as $$
  select reference from public.subscription_checkouts
   where creative_id = pg_temp.u(u) and status = 'PENDING' and reason::text = 'RENEWAL';
$$;
-- Notifications in one transaction share a time, so they are looked up by type.
create function pg_temp.note(u text, t text) returns text language sql as $$
  select type || ': ' || body from public.notifications where user_id = pg_temp.u(u) and type = t limit 1;
$$;
create function pg_temp.price(n int) returns bigint language sql as $$
  select public.capacity_price_at(n, 'NG');
$$;

-- Scheduling a lower capacity -----------------------------------------------------------
select throws_ok($$select public.schedule_capacity_change(pg_temp.u('a1'), 4)$$, 'P0001', 'INVALID_CAPACITY',
  'A lower capacity must be lower');
select throws_ok($$select public.schedule_capacity_change(pg_temp.u('a1'), 2,
  array[pg_temp.id('1001'), pg_temp.id('1002'), pg_temp.id('1003')])$$, 'P0001', 'TOO_MANY_KEPT',
  'At most the new capacity can be kept');
select throws_ok($$select public.schedule_capacity_change(pg_temp.u('a1'), 2, array[pg_temp.id('1001'), pg_temp.id('2001')])$$,
  'P0001', 'UNKNOWN_SERVICE', 'Only their own active Services can be kept');
select throws_ok($$select public.schedule_capacity_change(pg_temp.u('a1'), 2, array[pg_temp.id('1001'), pg_temp.id('1002')])$$,
  'P0001', 'FREE_SERVICE_NOT_KEPT', 'The free Service must be kept (docs/05 §52)');
select lives_ok($$select public.schedule_capacity_change(pg_temp.u('a1'), 2, array[pg_temp.id('1003'), pg_temp.id('1004')])$$,
  'Ada schedules 2 Services, keeping Web and Motion');
select is(pg_temp.sub('a1'), 'ACTIVE/4/2', 'The change waits for the period end (D-015)');
select is((select type::text from public.subscription_billing_events order by occurred_at desc, id desc limit 1),
  'DOWNGRADE_SCHEDULED', 'and is in the billing history');
select lives_ok($$select public.keep_current_capacity(pg_temp.u('a1'))$$, 'Keep 4 Services undoes it');
select is(pg_temp.sub('a1'), 'ACTIVE/4/-', 'nothing is scheduled');
select throws_ok($$select public.keep_current_capacity(pg_temp.u('a1'))$$, 'P0001', 'NOTHING_SCHEDULED',
  'There is nothing to undo twice');
select lives_ok($$select public.schedule_capacity_change(pg_temp.u('a1'), 2, array[pg_temp.id('1003'), pg_temp.id('1004')])$$,
  'Scheduled again for the test');
select is(pg_temp.live('a1'), 'Logo,Brand,Web,Motion', 'All four stay live until then');

-- The period ends: the lower capacity starts, then the card is charged ------------------
select pg_temp.end_period('a1');
create temp table w1 as select * from public.claim_billing_work();
select is((select count(*)::int from w1 where kind = 'CHARGE'), 2, 'Ada and Dami are charged');
select is((select w.amount_minor from w1 w join public.subscription_checkouts c using (reference)
            where c.creative_id = pg_temp.u('a1')), pg_temp.price(2), 'Ada at the 2-Service price');
select is(pg_temp.sub('a1'), 'ACTIVE/2/-', 'Ada is on 2 Services');
select is(pg_temp.live('a1'), 'Web,Motion', 'keeping the two she chose');
select ok(pg_temp.note('a1', 'SubscriptionReduced') like 'SubscriptionReduced: Your lower capacity started on % Logo and Brand are now inactive.%',
  'and is told which Services are inactive');
select is((select count(*)::int from public.claim_billing_work() where kind = 'CHARGE'), 0,
  'A charge in flight is never made twice');
select throws_ok($$select public.start_checkout(pg_temp.u('a1'), 3, 'NG', pg_temp.price(3), 'mgs_' || repeat('a', 32))$$,
  'P0001', 'PAYMENT_IN_PROGRESS', 'nor can the Creative pay while it is being charged');

-- Paystack confirms: the new month runs on from the renewal date -------------------------
create temp table ada_end as select current_period_end as e from public.creative_subscriptions where creative_id = pg_temp.u('a1');
select is(public.complete_checkout(pg_temp.pending('a1'), pg_temp.price(2), 'NGN', now()), 'APPLIED', 'Renewal applied');
select ok((select current_period_start = (select e from ada_end) and current_period_end = (select e from ada_end) + interval '1 month'
             from public.creative_subscriptions where creative_id = pg_temp.u('a1')),
  'The new month starts on the renewal date, not the payment time');
select is((select type::text from public.subscription_billing_events s join public.subscription_checkouts c
             on c.reference = s.paystack_reference where c.creative_id = pg_temp.u('a1') and c.reason::text = 'RENEWAL'),
  'PAYMENT_SUCCEEDED', 'recorded as a payment');
select is(pg_temp.live('a1'), 'Web,Motion', 'and no inactive Service comes back over capacity');

-- Dami's charge fails: past due, retries on days 1, 3 and 6 ------------------------------
select is(public.renewal_failed(pg_temp.pending('d1'), 'Insufficient funds'), 'FAILED', 'Dami''s card is declined');
select is(pg_temp.sub('d1'), 'PAST_DUE/2/-', 'Dami is past due, keeping 2 Services for the grace period');
select ok((select next_charge_at = past_due_since + interval '1 day' and renewal_attempts = 1
             from public.creative_subscriptions where creative_id = pg_temp.u('d1')), 'The card is tried again on day 1');
select ok(pg_temp.note('d1', 'SubscriptionPastDue') like 'SubscriptionPastDue: We couldn''t charge your card ₦% for 2 Services. Pay by % to keep them published.',
  'Dami is told what to pay and by when');
select is((select count(*)::int from public.email_delivery_jobs j join public.notifications n on n.id = j.notification_id
            where n.user_id = pg_temp.u('d1') and n.type = 'SubscriptionPastDue'), 1, 'by email too');
select is(public.renewal_failed(pg_temp.pending('d1')), 'IGNORED', 'A charge is failed once');

update public.creative_subscriptions set next_charge_at = now() - interval '1 minute' where creative_id = pg_temp.u('d1');
select is((select count(*)::int from public.claim_billing_work() where kind = 'CHARGE'), 1, 'Day 1: tried again');
select ok((select next_charge_at is null from public.creative_subscriptions where creative_id = pg_temp.u('d1')),
  'with no other try waiting meanwhile');
select public.renewal_failed(pg_temp.pending('d1'));
select ok((select next_charge_at = past_due_since + interval '3 days' and renewal_attempts = 2
             from public.creative_subscriptions where creative_id = pg_temp.u('d1')), 'Then day 3');
update public.creative_subscriptions set next_charge_at = now() - interval '1 minute' where creative_id = pg_temp.u('d1');
select is((select count(*)::int from public.claim_billing_work() where kind = 'CHARGE'), 1, 'Day 3: tried again');
select public.renewal_failed(pg_temp.pending('d1'));
select ok((select next_charge_at = past_due_since + interval '6 days' from public.creative_subscriptions
            where creative_id = pg_temp.u('d1')), 'Then day 6');
update public.creative_subscriptions set next_charge_at = now() - interval '1 minute' where creative_id = pg_temp.u('d1');
select is((select count(*)::int from public.claim_billing_work() where kind = 'CHARGE'), 1, 'Day 6: tried again');
select public.renewal_failed(pg_temp.pending('d1'));
select ok((select next_charge_at is null and renewal_attempts = 4 from public.creative_subscriptions
            where creative_id = pg_temp.u('d1')), 'and no more tries after that');

-- A charge with no answer is checked with Paystack ---------------------------------------
select pg_temp.end_period('c1');
select is((select count(*)::int from public.claim_billing_work() where kind = 'CHARGE'), 1, 'Tunde is charged');
update public.subscription_checkouts set created_at = now() - interval '11 minutes'
 where reference = pg_temp.pending('c1');
select is((select count(*)::int from public.claim_billing_work() where kind = 'VERIFY'), 1,
  'After 10 minutes without an answer the server asks Paystack');
update public.subscription_checkouts set created_at = now() - interval '25 hours'
 where reference = pg_temp.pending('c1');
select is((select count(*)::int from public.claim_billing_work() where kind = 'VERIFY'), 0,
  'After a day with no answer it stops waiting');
select is(pg_temp.sub('c1'), 'PAST_DUE/3/-', 'and counts as declined, so Tunde is past due');

-- Reminder 2 days before the end, once --------------------------------------------------
update public.creative_subscriptions set past_due_since = now() - interval '5 days' - interval '1 hour'
 where creative_id = pg_temp.u('d1');
select pg_temp.work();
select ok(pg_temp.note('d1', 'SubscriptionGraceEnding') like 'SubscriptionGraceEnding: Pay ₦% by % to keep 2 Services published.%',
  'Dami is reminded 2 days before the end');
select pg_temp.work();
select is((select count(*)::int from public.notifications where user_id = pg_temp.u('d1')
            and type = 'SubscriptionGraceEnding'), 1, 'once');

-- Expiry after 7 days -------------------------------------------------------------------
update public.creative_subscriptions set past_due_since = now() - interval '7 days' - interval '1 minute'
 where creative_id = pg_temp.u('d1');
select pg_temp.work();
select is(pg_temp.sub('d1'), 'EXPIRED/1/-', 'Dami expires: back to 1 free Service (D-015)');
select is(pg_temp.live('d1'), 'Copy', 'with one Service still live');
select ok(not exists (select 1 from public.subscription_payment_authorizations a join public.creative_subscriptions s
                       on s.id = a.subscription_id where s.creative_id = pg_temp.u('d1'))
          and (select card_last4 is null from public.creative_subscriptions where creative_id = pg_temp.u('d1')),
  'and the saved card is deleted');
select ok(pg_temp.note('d1', 'SubscriptionExpired') like 'SubscriptionExpired: We didn''t receive your payment%',
  'Dami is told');

-- Tunde, past due, recovers by paying; then cancels and the D-016 fallback applies ---------
select is(public.start_checkout(pg_temp.u('c1'), 3, 'NG', pg_temp.price(3), 'mgs_' || repeat('c', 32))::text, 'RECOVER',
  'Tunde pays the overdue month himself');
select public.complete_checkout('mgs_' || repeat('c', 32), pg_temp.price(3), 'NGN', now());
select is(pg_temp.sub('c1'), 'ACTIVE/3/-', 'and is active again');
select lives_ok($$select public.schedule_capacity_change(pg_temp.u('c1'), 1)$$, 'Tunde ends his paid capacity');
select ok((select cancel_at_period_end from public.creative_subscriptions where creative_id = pg_temp.u('c1')),
  'at the end of the period');
select pg_temp.end_period('c1');
select pg_temp.work();
select is(pg_temp.sub('c1'), 'CANCELLED/1/-', 'Tunde is back to 1 free Service, nothing charged');
select is(pg_temp.live('c1'), 'Apps', 'His earliest published Service keeps the free slot (D-016)');
select ok(not exists (select 1 from public.subscription_checkouts where creative_id = pg_temp.u('c1') and status = 'PENDING'),
  'No charge was made');

-- Who may call ----------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
select throws_ok($$select public.claim_billing_work()$$, '42501', null, 'People can''t run billing');
select throws_ok($$select public.schedule_capacity_change(pg_temp.u('a1'), 1)$$, '42501', null,
  'or change capacity directly');
reset role;

select * from finish();
rollback;
