-- D-077: a paid period renews on the day its billing cycle began, or on the
-- month's last day when the month is shorter.
-- Run with `pnpm db:test` (local Supabase). Function calls run as the server would.
begin;
create extension if not exists pgtap with schema extensions;
-- Start empty: the local seed (supabase/seed.sql) comes back on rollback.
truncate auth.users, public.service_categories cascade;
select plan(17);

-- The date rule ---------------------------------------------------------------------------
select is(public.add_billing_month('2027-01-31 09:00Z', 31), '2027-02-28 09:00Z'::timestamptz,
  '31 January renews on 28 February');
select is(public.add_billing_month('2027-02-28 09:00Z', 31), '2027-03-31 09:00Z'::timestamptz,
  'and then on 31 March, back on the cycle''s day');
select is(public.add_billing_month('2027-03-31 09:00Z', 31), '2027-04-30 09:00Z'::timestamptz,
  'and on 30 April');
select is(public.add_billing_month('2028-01-31 09:00Z', 31), '2028-02-29 09:00Z'::timestamptz,
  'A leap year renews on 29 February');
select is(public.add_billing_month('2027-12-31 23:30Z', 31), '2028-01-31 23:30Z'::timestamptz,
  'December rolls into the next year, keeping the time of day');
select is(public.add_billing_month('2027-01-15 12:00Z', 15), '2027-02-15 12:00Z'::timestamptz,
  'Days every month has are unchanged');
select is(public.add_billing_month('2027-01-31 23:30-02', 1), '2027-03-01 01:30Z'::timestamptz,
  'Days are counted in UTC');

-- Through payments ------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at, is_anonymous)
values ('00000000-0000-0000-0000-0000000000a1', 'ada@example.com', '{"full_name":"Ada Okafor"}', now(), false);
update public.profiles set account_status = 'ACTIVE';
insert into public.creative_profiles (user_id, username, display_name, professional_title, introduction)
values ('00000000-0000-0000-0000-0000000000a1', 'ada', 'Ada Okafor', 'Designer', 'Hello');

create function pg_temp.ref(n text) returns text language sql as $$
  select 'mgs_' || lpad(n, 32, '0');
$$;
create function pg_temp.start(target int, amount bigint, n text) returns text language sql as $$
  select public.start_checkout('00000000-0000-0000-0000-0000000000a1', target, 'NG', amount, pg_temp.ref(n))::text;
$$;
create function pg_temp.pay(n text, amount bigint, paid_at timestamptz) returns text language sql as $$
  select public.complete_checkout(pg_temp.ref(n), amount, 'NGN', paid_at);
$$;
create function pg_temp.period() returns text language sql as $$
  select to_char(current_period_start at time zone 'UTC', 'YYYY-MM-DD') || ' to '
      || to_char(current_period_end at time zone 'UTC', 'YYYY-MM-DD') || ', day ' || billing_anchor_day
    from public.creative_subscriptions where creative_id = '00000000-0000-0000-0000-0000000000a1';
$$;
create function pg_temp.overdue() returns void language sql as $$
  update public.creative_subscriptions set status = 'PAST_DUE', past_due_since = current_period_end
   where creative_id = '00000000-0000-0000-0000-0000000000a1';
$$;

select is(pg_temp.start(3, 400000, '1'), 'UPGRADE', 'Ada starts paying for 3 Services');
select is(pg_temp.pay('1', 400000, '2027-01-31 09:00Z'), 'APPLIED', 'and pays on 31 January');
select is(pg_temp.period(), '2027-01-31 to 2027-02-28, day 31', 'Her first period ends on 28 February');

select pg_temp.overdue();
select is(pg_temp.start(3, 400000, '2'), 'RECOVER', 'The February payment is late');
select is(pg_temp.pay('2', 400000, '2027-03-02 10:00Z'), 'APPLIED', 'and paid on 2 March');
select is(pg_temp.period(), '2027-02-28 to 2027-03-31, day 31',
  'The next period runs to 31 March, not 28 March');

select pg_temp.overdue();
select is(pg_temp.start(3, 400000, '3'), 'RECOVER', 'Another late payment');
select is(pg_temp.pay('3', 400000, '2027-04-01 10:00Z'), 'APPLIED', 'paid on 1 April');
select is(pg_temp.period(), '2027-03-31 to 2027-04-30, day 31', 'runs to 30 April');

select pg_temp.start(5, 500000, '4');
select pg_temp.pay('4', 500000, '2027-05-15 12:00Z');
select is(pg_temp.period(), '2027-05-15 to 2027-06-15, day 15',
  'An upgrade starts a new cycle on its payment day (D-015)');

select * from finish();
rollback;
