-- Local development seed only. Never run against production.
-- GENERATED from src/lib/fixtures by src/lib/db/seed-from-fixtures.ts.
-- Do not edit by hand: change the fixtures and run `pnpm db:seed`.

-- People. Fictional, example.com addresses only.
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at, is_anonymous, created_at) values
  ('50e94055-90c1-5e55-9d75-1fefdfc9dfb9', 'ada@example.com', '{"full_name":"Ada Okafor"}', '2026-07-13T09:14:24.000Z', false, '2026-07-13T09:00:00.000Z'),
  ('8c5e56bb-84ee-5815-9869-7ba60a090edc', 'tunde@example.com', '{"full_name":"Tunde Bakare"}', '2026-08-12T09:14:24.000Z', false, '2026-08-12T09:00:00.000Z'),
  ('13f3be7b-23e9-5c74-9250-1c2926062136', 'mira@example.com', '{"full_name":"Mira Patel"}', '2026-04-24T09:14:24.000Z', false, '2026-04-24T09:00:00.000Z'),
  ('29120c55-cd20-5522-9ccc-f13085c88739', 'sola@example.com', '{"full_name":"Sola Adeyemi"}', '2026-06-13T09:14:24.000Z', false, '2026-06-13T09:00:00.000Z'),
  ('01e09869-7054-5f09-955c-0b7e3c98b639', 'leo@example.com', '{"full_name":"Leo Hart"}', '2026-09-11T09:14:24.000Z', false, '2026-09-11T09:00:00.000Z'),
  ('3ccc07f6-7aec-59f4-8163-6db7fc3aee8a', 'kemi@example.com', '{"full_name":"Kemi Adeyemi"}', '2026-10-01T09:14:24.000Z', false, '2026-10-01T09:00:00.000Z'),
  ('60c69e2a-f466-53c1-b628-ebb0a46b9925', 'daniel@example.com', '{"full_name":"Daniel Mensah"}', '2026-10-06T09:14:24.000Z', false, '2026-10-06T09:00:00.000Z'),
  ('7eb61dcf-6774-5404-a653-34b0c0a7b311', 'priya@example.com', '{"full_name":"Priya Shah"}', '2026-10-11T09:14:24.000Z', false, '2026-10-11T09:00:00.000Z'),
  ('c73ae84f-3907-5551-af29-abe6f2bcb13f', 'femi@example.com', '{"full_name":"Femi Johnson"}', '2026-11-09T09:14:24.000Z', false, '2026-11-09T09:00:00.000Z'),
  ('02cf434c-396b-5785-b596-cc0555a18d40', 'spam@example.com', '{"full_name":"Spam Account"}', '2026-10-31T09:14:24.000Z', false, '2026-10-31T09:00:00.000Z'),
  ('5df9f001-4c53-5715-af69-fa4ffb6b15d0', 'admin@example.com', '{"full_name":"Modgeto Support"}', '2026-01-14T09:14:24.000Z', false, '2026-01-14T09:00:00.000Z');
update public.profiles set phone = '+2348031234567', email_verified_at = '2026-07-13T09:14:24.000Z', phone_verified_at = '2026-07-13T09:28:48.000Z', account_status = 'ACTIVE', created_at = '2026-07-13T09:00:00.000Z' where id = '50e94055-90c1-5e55-9d75-1fefdfc9dfb9';
update public.profiles set phone = '+2348059876543', email_verified_at = '2026-08-12T09:14:24.000Z', phone_verified_at = '2026-08-12T09:28:48.000Z', account_status = 'ACTIVE', created_at = '2026-08-12T09:00:00.000Z' where id = '8c5e56bb-84ee-5815-9869-7ba60a090edc';
update public.profiles set phone = '+447700900123', email_verified_at = '2026-04-24T09:14:24.000Z', phone_verified_at = '2026-04-24T09:28:48.000Z', account_status = 'ACTIVE', created_at = '2026-04-24T09:00:00.000Z' where id = '13f3be7b-23e9-5c74-9250-1c2926062136';
update public.profiles set phone = '+33612345678', email_verified_at = '2026-06-13T09:14:24.000Z', phone_verified_at = '2026-06-13T09:28:48.000Z', account_status = 'ACTIVE', created_at = '2026-06-13T09:00:00.000Z' where id = '29120c55-cd20-5522-9ccc-f13085c88739';
update public.profiles set phone = '+14155550123', email_verified_at = '2026-09-11T09:14:24.000Z', phone_verified_at = '2026-09-11T09:28:48.000Z', account_status = 'ACTIVE', created_at = '2026-09-11T09:00:00.000Z' where id = '01e09869-7054-5f09-955c-0b7e3c98b639';
update public.profiles set phone = '+2348021112233', email_verified_at = '2026-10-01T09:14:24.000Z', phone_verified_at = '2026-10-01T09:28:48.000Z', account_status = 'ACTIVE', created_at = '2026-10-01T09:00:00.000Z' where id = '3ccc07f6-7aec-59f4-8163-6db7fc3aee8a';
update public.profiles set phone = '+233201234567', email_verified_at = '2026-10-06T09:14:24.000Z', phone_verified_at = '2026-10-06T09:28:48.000Z', account_status = 'ACTIVE', created_at = '2026-10-06T09:00:00.000Z' where id = '60c69e2a-f466-53c1-b628-ebb0a46b9925';
update public.profiles set phone = '+447700900456', email_verified_at = '2026-10-11T09:14:24.000Z', phone_verified_at = '2026-10-11T09:28:48.000Z', account_status = 'ACTIVE', created_at = '2026-10-11T09:00:00.000Z' where id = '7eb61dcf-6774-5404-a653-34b0c0a7b311';
update public.profiles set phone = '+2348099990000', email_verified_at = '2026-11-09T09:14:24.000Z', phone_verified_at = null, account_status = 'PENDING_VERIFICATION', created_at = '2026-11-09T09:00:00.000Z' where id = 'c73ae84f-3907-5551-af29-abe6f2bcb13f';
update public.profiles set phone = '+2348000000000', email_verified_at = '2026-10-31T09:14:24.000Z', phone_verified_at = '2026-10-31T09:28:48.000Z', account_status = 'SUSPENDED', created_at = '2026-10-31T09:00:00.000Z' where id = '02cf434c-396b-5785-b596-cc0555a18d40';
update public.profiles set phone = '+2348010000000', email_verified_at = '2026-01-14T09:14:24.000Z', phone_verified_at = '2026-01-14T09:28:48.000Z', account_status = 'ACTIVE', created_at = '2026-01-14T09:00:00.000Z' where id = '5df9f001-4c53-5715-af69-fa4ffb6b15d0';
insert into public.admin_users (user_id, granted_at) values
  ('5df9f001-4c53-5715-af69-fa4ffb6b15d0', '2026-01-14T09:00:00.000Z');

-- Categories (launch list is roadmap Q6).
insert into public.service_categories (id, name, display_order, active) values
  ('6f9f928c-6231-517a-9e5a-4a7e6b1560bc', 'Design', 1, true),
  ('fa9d9790-1b21-5ba7-8160-1a10bea3f428', 'Development', 2, true),
  ('72d2ff66-96e5-55ae-af89-d70dda832ebe', 'Writing', 3, true),
  ('6029d0b8-cfc2-50ad-8394-884c665cf1d6', 'Motion and Media', 4, true);

-- Creatives. Each gets a free subscription from a trigger, updated below.
insert into public.creative_profiles (user_id, username, display_name, professional_title, introduction, about, location, availability, availability_note, created_at) values
  ('50e94055-90c1-5e55-9d75-1fefdfc9dfb9', 'ada', 'Ada Okafor', 'Brand and UI Designer', 'I help early-stage brands look as good as the work behind them.', 'Eight years designing identities and product interfaces for founders across Lagos, Accra and London. I work in focused sprints, share progress early, and hand over files your team can actually use.', 'Lagos, Nigeria', 'AVAILABLE', null, '2026-07-15T09:00:00.000Z'),
  ('8c5e56bb-84ee-5815-9869-7ba60a090edc', 'tunde', 'Tunde Bakare', 'Webflow and Frontend Developer', 'Fast, accessible marketing sites that your team can edit without calling me.', null, 'Abuja, Nigeria', 'LIMITED', 'Booking projects that start from December.', '2026-08-14T09:00:00.000Z'),
  ('13f3be7b-23e9-5c74-9250-1c2926062136', 'mira', 'Mira Patel', 'Conversion Copywriter', 'Website and product copy that sounds like you and sells like you mean it.', null, 'London, United Kingdom', 'UNAVAILABLE', null, '2026-04-26T09:00:00.000Z'),
  ('29120c55-cd20-5522-9ccc-f13085c88739', 'sola', 'Sola Adeyemi', 'Motion Designer', 'Logo animations and launch films with a little bounce.', null, 'Paris, France', 'AVAILABLE', null, '2026-06-15T09:00:00.000Z'),
  ('01e09869-7054-5f09-955c-0b7e3c98b639', 'leo', 'Leo Hart', 'Product Designer', 'Product design for B2B tools.', null, 'San Francisco, United States', 'AVAILABLE', null, '2026-09-13T09:00:00.000Z');
insert into public.creative_commercial_defaults (creative_id, default_currency, default_commitment_bps) values
  ('50e94055-90c1-5e55-9d75-1fefdfc9dfb9', 'NGN', 5000),
  ('8c5e56bb-84ee-5815-9869-7ba60a090edc', 'USD', null),
  ('13f3be7b-23e9-5c74-9250-1c2926062136', 'GBP', 3000),
  ('29120c55-cd20-5522-9ccc-f13085c88739', 'EUR', null),
  ('01e09869-7054-5f09-955c-0b7e3c98b639', 'USD', null);
insert into public.creative_disciplines (creative_id, discipline) values
  ('50e94055-90c1-5e55-9d75-1fefdfc9dfb9', 'DESIGN'),
  ('8c5e56bb-84ee-5815-9869-7ba60a090edc', 'DEVELOPMENT'),
  ('13f3be7b-23e9-5c74-9250-1c2926062136', 'WRITING'),
  ('29120c55-cd20-5522-9ccc-f13085c88739', 'MOTION_MEDIA'),
  ('01e09869-7054-5f09-955c-0b7e3c98b639', 'DESIGN');
insert into public.creative_links (id, creative_id, type, label, url, display_order) values
  ('da9b4015-ee65-5bca-854d-8c57028437fa', '50e94055-90c1-5e55-9d75-1fefdfc9dfb9', 'BEHANCE', null, 'https://www.behance.net/example-ada', 1),
  ('bd4dc100-e00f-5239-97b1-d2e0c7f47422', '50e94055-90c1-5e55-9d75-1fefdfc9dfb9', 'DRIBBBLE', null, 'https://dribbble.com/example-ada', 2),
  ('4667f498-e907-578b-b12d-e2626357efc9', '50e94055-90c1-5e55-9d75-1fefdfc9dfb9', 'LINKEDIN', null, 'https://www.linkedin.com/in/example-ada', 3),
  ('e137337b-a8e8-5102-a7a0-44462f1b17bd', '8c5e56bb-84ee-5815-9869-7ba60a090edc', 'GITHUB', null, 'https://github.com/example-tunde', 1),
  ('2afffa0f-af5c-55fe-80a0-1f34fb8d41bc', '13f3be7b-23e9-5c74-9250-1c2926062136', 'PORTFOLIO', 'Portfolio', 'https://mira.example.com', 1);
insert into public.creative_payment_methods (id, creative_id, type, label, instructions, active) values
  ('46e023ae-891e-5df7-8426-56207b37f6da', '50e94055-90c1-5e55-9d75-1fefdfc9dfb9', 'BANK_TRANSFER', 'Bank transfer (Naira)', 'Account name: Ada Okafor Studio
Bank: Example Microfinance Bank
Account number: 0123456789', true),
  ('33f7bb8b-1368-5182-bb15-09580d259a1f', '50e94055-90c1-5e55-9d75-1fefdfc9dfb9', 'PAYPAL', 'PayPal', 'Send to payments@ada.example.com and add your Request reference.', true),
  ('ce69abb9-0efa-5eee-b5f8-d40670abe9d5', '13f3be7b-23e9-5c74-9250-1c2926062136', 'BANK_TRANSFER', 'UK bank transfer', 'Account name: Mira Patel Ltd
Sort code: 00-00-00
Account number: 12345678', true);

-- Subscriptions (before Services, which need capacity).
update public.creative_subscriptions set id = 'ea15750d-f10c-5ef0-b5b5-c6aecc2b3ddc', market = 'NG', status = 'ACTIVE', published_service_limit = 5, scheduled_service_limit = null, past_due_since = null, current_period_start = '2026-10-29T09:00:00.000Z', current_period_end = '2026-11-28T09:00:00.000Z', cancel_at_period_end = false, paystack_customer_code = 'CUS_example_ada', paystack_subscription_code = 'SUB_example_ada', created_at = '2026-08-02T09:00:00.000Z' where creative_id = '50e94055-90c1-5e55-9d75-1fefdfc9dfb9';
update public.creative_subscriptions set id = 'bb684b78-df3f-5a2b-9d03-e880c7b439a8', market = null, status = 'FREE', published_service_limit = 1, scheduled_service_limit = null, past_due_since = null, current_period_start = null, current_period_end = null, cancel_at_period_end = false, paystack_customer_code = null, paystack_subscription_code = null, created_at = '2026-08-14T09:00:00.000Z' where creative_id = '8c5e56bb-84ee-5815-9869-7ba60a090edc';
update public.creative_subscriptions set id = 'c0a10ff6-9816-5ce9-9904-21013b71196b', market = 'INTL', status = 'PAST_DUE', published_service_limit = 3, scheduled_service_limit = null, past_due_since = '2026-11-07T09:00:00.000Z', current_period_start = '2026-10-08T09:00:00.000Z', current_period_end = '2026-11-07T09:00:00.000Z', cancel_at_period_end = false, paystack_customer_code = 'CUS_example_mira', paystack_subscription_code = 'SUB_example_mira', created_at = '2026-05-04T09:00:00.000Z' where creative_id = '13f3be7b-23e9-5c74-9250-1c2926062136';
update public.creative_subscriptions set id = '0474a046-db5e-5902-8acf-3e604915ac2b', market = 'INTL', status = 'EXPIRED', published_service_limit = 1, scheduled_service_limit = null, past_due_since = null, current_period_start = '2026-09-21T09:00:00.000Z', current_period_end = '2026-10-21T09:00:00.000Z', cancel_at_period_end = false, paystack_customer_code = null, paystack_subscription_code = null, created_at = '2026-06-18T09:00:00.000Z' where creative_id = '29120c55-cd20-5522-9ccc-f13085c88739';
update public.creative_subscriptions set id = '90ee5bd4-4c5a-5692-ba33-778355f0de85', market = 'INTL', status = 'CANCELLED', published_service_limit = 1, scheduled_service_limit = null, past_due_since = null, current_period_start = '2026-10-01T09:00:00.000Z', current_period_end = '2026-10-31T09:00:00.000Z', cancel_at_period_end = false, paystack_customer_code = null, paystack_subscription_code = null, created_at = '2026-09-13T09:00:00.000Z' where creative_id = '01e09869-7054-5f09-955c-0b7e3c98b639';

-- Services.

-- Brand Identity
insert into public.services (id, creative_id, category_id, name, slug, short_description, detailed_description, currency, pricing_mode, base_amount_minor, revision_kind, revision_count, additional_revision_amount_minor, commitment_mode, commitment_bps, terms_content, brief_intro, terms_version, terms_updated_at, lifecycle, moderation, display_order, created_at, updated_at, published_at) values
  ('9660256f-62b4-5f99-93fe-b16686b6d14f', '50e94055-90c1-5e55-9d75-1fefdfc9dfb9', '6f9f928c-6231-517a-9e5a-4a7e6b1560bc', 'Brand Identity', 'brand-identity', 'A complete identity system: logo, colour, type and the rules to use them.', 'We start with a short discovery call, explore three directions, then refine one into a system your team can use everywhere.', 'NGN', 'PACKAGE', null, 'FIXED', 2, 3000000, 'CREATIVE_DEFAULT', null, 'Work starts once the commitment payment is confirmed and the Project is started on Modgeto.

Revision rounds are counted per Deliverable. Extra rounds are quoted separately.

Final files are delivered after the full Project total is paid outside Modgeto.

Either party can end the Project with written notice. Work completed so far is billed.', 'A few questions so I can start with real context. It takes about 10 minutes, and you can come back to it.', 1, '2026-09-11T09:00:00.000Z', 'PUBLISHED', 'NORMAL', 1, '2026-07-23T09:00:00.000Z', '2026-08-02T09:00:00.000Z', '2026-08-02T09:00:00.000Z');
insert into public.service_packages (id, service_id, name, description, amount_minor, recommended, turnaround_value, turnaround_unit, revision_kind, revision_count, limits_addons, display_order) values
  ('978ca456-b10f-55de-a97e-aa0457b9ef2b', '9660256f-62b4-5f99-93fe-b16686b6d14f', 'Essential', 'A logo and colour palette to launch with.', 25000000, false, 2, 'WEEKS', 'FIXED', 1, true, 1),
  ('ad35df46-f279-58a9-8100-72e0340f5010', '9660256f-62b4-5f99-93fe-b16686b6d14f', 'Standard', 'The full identity with typography and core applications.', 45000000, true, 3, 'WEEKS', 'FIXED', 2, false, 2),
  ('975560a4-e2f3-5e65-a61f-e9247f840886', '9660256f-62b4-5f99-93fe-b16686b6d14f', 'Complete', 'Identity, guidelines and a launch kit for social and print.', 70000000, false, 5, 'WEEKS', 'FIXED', 3, false, 3);
insert into public.service_addons (id, service_id, name, description, amount_minor, allows_quantity, minimum_quantity, maximum_quantity, active, display_order) values
  ('848986b0-d433-5972-ab1a-8905674dff85', '9660256f-62b4-5f99-93fe-b16686b6d14f', 'Brand guidelines', 'A 20-page PDF guide.', 8000000, false, null, null, true, 1),
  ('8e168bc3-1b74-5e79-832b-b0a56d415553', '9660256f-62b4-5f99-93fe-b16686b6d14f', 'Social templates', 'Editable templates, priced per template.', 1500000, true, 1, 10, true, 2),
  ('e433c9ce-7170-592a-850e-3343bea8e708', '9660256f-62b4-5f99-93fe-b16686b6d14f', 'Stationery set', 'Business card, letterhead and email signature.', 4000000, false, null, null, true, 3);
insert into public.service_package_addons (service_id, package_id, addon_id) values
  ('9660256f-62b4-5f99-93fe-b16686b6d14f', '978ca456-b10f-55de-a97e-aa0457b9ef2b', '848986b0-d433-5972-ab1a-8905674dff85'),
  ('9660256f-62b4-5f99-93fe-b16686b6d14f', '978ca456-b10f-55de-a97e-aa0457b9ef2b', 'e433c9ce-7170-592a-850e-3343bea8e708');
insert into public.service_deliverables (id, service_id, package_id, name, description, display_order) values
  ('7e3c7997-3667-57e5-8124-6f32636087dc', '9660256f-62b4-5f99-93fe-b16686b6d14f', null, 'Primary logo and variations', null, 1),
  ('5b6840c6-45c3-572e-bbd8-28f1380c5857', '9660256f-62b4-5f99-93fe-b16686b6d14f', null, 'Colour palette', null, 2),
  ('3a2b32f0-5cef-562a-96ac-7d9d0d245e4e', '9660256f-62b4-5f99-93fe-b16686b6d14f', 'ad35df46-f279-58a9-8100-72e0340f5010', 'Typography system', null, 3),
  ('168d3529-b5cb-5627-8b27-c90ed7151c24', '9660256f-62b4-5f99-93fe-b16686b6d14f', '975560a4-e2f3-5e65-a61f-e9247f840886', 'Typography system', null, 3),
  ('2de2f5d1-5923-5f2e-aea1-c548b2df14f4', '9660256f-62b4-5f99-93fe-b16686b6d14f', '975560a4-e2f3-5e65-a61f-e9247f840886', 'Launch kit', 'Social and print templates.', 4);
insert into public.service_option_groups (id, service_id, label, selection_mode, required, display_order) values
  ('734d7fa9-0e20-5913-ba7b-c41b6be6d857', '9660256f-62b4-5f99-93fe-b16686b6d14f', 'Primary use', 'SINGLE', true, 0);
insert into public.service_options (id, service_id, option_group_id, label, price_modifier_minor, display_order) values
  ('3d5cd590-d55d-5621-9130-0c6210262ba7', '9660256f-62b4-5f99-93fe-b16686b6d14f', '734d7fa9-0e20-5913-ba7b-c41b6be6d857', 'Digital first', 0, 0),
  ('c084aa8f-ca94-551f-995f-097e4bf9fab1', '9660256f-62b4-5f99-93fe-b16686b6d14f', '734d7fa9-0e20-5913-ba7b-c41b6be6d857', 'Print and digital', 5000000, 1);
insert into public.service_quantity_rules (id, service_id, unit_name, unit_amount_minor, minimum, maximum, default_quantity, display_order) values
  ('d9aca6b1-72b4-550e-84d4-19516b8717b6', '9660256f-62b4-5f99-93fe-b16686b6d14f', 'Extra logo concept', 2500000, 0, 5, 0, 0);
insert into public.service_dependencies (service_id, prerequisite_type, prerequisite_id, dependent_type, dependent_id) values
  ('9660256f-62b4-5f99-93fe-b16686b6d14f', 'ADDON', '848986b0-d433-5972-ab1a-8905674dff85', 'ADDON', '8e168bc3-1b74-5e79-832b-b0a56d415553');
insert into public.service_delivery_options (id, service_id, label, is_standard, modifier_kind, modifier_amount_minor, modifier_bps, turnaround_value, turnaround_unit, display_order) values
  ('de5594dd-7b4a-5b5d-b25e-e676b027c2ae', '9660256f-62b4-5f99-93fe-b16686b6d14f', 'Standard', true, null, null, null, 3, 'WEEKS', 0),
  ('e40c75c8-0ac6-5c90-95b4-63fd1d02cb69', '9660256f-62b4-5f99-93fe-b16686b6d14f', 'Priority', false, 'FIXED', 5000000, null, 2, 'WEEKS', 1),
  ('7d009006-cac4-5034-9c77-0499a14bcf93', '9660256f-62b4-5f99-93fe-b16686b6d14f', 'Rush', false, 'PERCENT', null, 2500, 1, 'WEEKS', 2);
insert into public.service_payment_methods (service_id, creative_id, payment_method_id) values
  ('9660256f-62b4-5f99-93fe-b16686b6d14f', '50e94055-90c1-5e55-9d75-1fefdfc9dfb9', '46e023ae-891e-5df7-8426-56207b37f6da'),
  ('9660256f-62b4-5f99-93fe-b16686b6d14f', '50e94055-90c1-5e55-9d75-1fefdfc9dfb9', '33f7bb8b-1368-5182-bb15-09580d259a1f');
insert into public.service_work_samples (id, service_id, title, description, external_url, display_order) values
  ('fb8cf220-3087-592e-9bd5-4662fe8c1fe3', '9660256f-62b4-5f99-93fe-b16686b6d14f', 'Okra Market identity', 'Logo and packaging system.', null, 1),
  ('c389f56b-a65e-5d5f-b652-cd330b20c997', '9660256f-62b4-5f99-93fe-b16686b6d14f', 'Harbor Coffee rebrand', null, null, 2);
insert into public.brief_sections (id, service_id, title, intro, display_order) values
  ('e731adfc-a034-5c4d-8f33-0b4049cdec33', '9660256f-62b4-5f99-93fe-b16686b6d14f', 'Your business', null, 0),
  ('9da186dc-d5c6-5a7e-831b-911ef2a2dffa', '9660256f-62b4-5f99-93fe-b16686b6d14f', 'Current identity', null, 1),
  ('d092e42b-eba3-5c4a-9cd9-e1d3d27fabf4', '9660256f-62b4-5f99-93fe-b16686b6d14f', 'Direction', null, 2);
insert into public.brief_questions (id, service_id, section_id, type, label, description, guidance, required, allow_multiple, condition_source_question_id, condition_equals, display_order) values
  ('1148f272-ea4a-575b-a81b-9c58922a7b95', '9660256f-62b4-5f99-93fe-b16686b6d14f', 'e731adfc-a034-5c4d-8f33-0b4049cdec33', 'SHORT_TEXT', 'Business or brand name', null, 'Exactly as it should appear, e.g. Bloom & Co', true, false, null, null, 0),
  ('535b9476-8ef3-5b33-bb0b-6ec544b9caa5', '9660256f-62b4-5f99-93fe-b16686b6d14f', 'e731adfc-a034-5c4d-8f33-0b4049cdec33', 'LONG_TEXT', 'What does your business do, and for whom?', 'Two or three sentences is plenty.', null, true, false, null, null, 1),
  ('2ebe341c-c9d2-54d9-bcb9-889b1df77c03', '9660256f-62b4-5f99-93fe-b16686b6d14f', 'e731adfc-a034-5c4d-8f33-0b4049cdec33', 'URL', 'Current website or social page', null, null, false, false, null, null, 2),
  ('9ff4baf7-ffbf-5837-a082-f87547c46fda', '9660256f-62b4-5f99-93fe-b16686b6d14f', 'e731adfc-a034-5c4d-8f33-0b4049cdec33', 'DROPDOWN', 'Where is the business today?', null, null, true, false, null, null, 3),
  ('d2b4533f-4961-5e5f-b178-6943b072552c', '9660256f-62b4-5f99-93fe-b16686b6d14f', 'e731adfc-a034-5c4d-8f33-0b4049cdec33', 'NUMBER', 'How many people work on the brand?', null, null, false, false, null, null, 4),
  ('b3fcc554-9c14-5843-8b2c-e969b9170a3e', '9660256f-62b4-5f99-93fe-b16686b6d14f', '9da186dc-d5c6-5a7e-831b-911ef2a2dffa', 'SINGLE_CHOICE', 'Do you have an existing logo?', null, null, true, false, null, null, 0),
  ('65d79cc0-392b-5aa6-83e0-d7c8e395c49c', '9660256f-62b4-5f99-93fe-b16686b6d14f', '9da186dc-d5c6-5a7e-831b-911ef2a2dffa', 'FILE', 'Upload your current logo', null, null, true, false, 'b3fcc554-9c14-5843-8b2c-e969b9170a3e', '6171fd24-ced9-5096-a639-eb8602a3ddda', 1),
  ('4c66d332-88b0-5e43-8d1c-97e329527fc4', '9660256f-62b4-5f99-93fe-b16686b6d14f', '9da186dc-d5c6-5a7e-831b-911ef2a2dffa', 'MULTIPLE_FILE', 'Any other brand material', null, null, false, false, null, null, 2),
  ('1ac33a0a-dce1-551e-bf38-6295cae495bf', '9660256f-62b4-5f99-93fe-b16686b6d14f', 'd092e42b-eba3-5c4a-9cd9-e1d3d27fabf4', 'VISUAL_SELECTION', 'Which logo directions resonate with you?', 'Choose any that feel right. We''ll explore up to three.', null, true, true, null, null, 0),
  ('c56dc343-be69-59ce-8eb4-97d4e39734bd', '9660256f-62b4-5f99-93fe-b16686b6d14f', 'd092e42b-eba3-5c4a-9cd9-e1d3d27fabf4', 'LONG_TEXT', 'What do you like about the directions you chose?', null, null, false, false, null, null, 1),
  ('67b506a7-f626-539d-85f4-a2045b1ef5af', '9660256f-62b4-5f99-93fe-b16686b6d14f', 'd092e42b-eba3-5c4a-9cd9-e1d3d27fabf4', 'MULTIPLE_CHOICE', 'Which words should people associate with the brand?', null, null, true, false, null, null, 2);
insert into public.brief_question_choices (id, service_id, question_id, label, display_order) values
  ('8cb06a2a-95da-5702-b80c-65f1ae21271a', '9660256f-62b4-5f99-93fe-b16686b6d14f', '9ff4baf7-ffbf-5837-a082-f87547c46fda', 'Still an idea', 0),
  ('a39d1779-7b13-5577-baef-5279016e19bf', '9660256f-62b4-5f99-93fe-b16686b6d14f', '9ff4baf7-ffbf-5837-a082-f87547c46fda', 'Launching in the next 3 months', 1),
  ('d6ea329c-c5e8-5f46-ad46-2d64622486ab', '9660256f-62b4-5f99-93fe-b16686b6d14f', '9ff4baf7-ffbf-5837-a082-f87547c46fda', 'Already trading', 2),
  ('6171fd24-ced9-5096-a639-eb8602a3ddda', '9660256f-62b4-5f99-93fe-b16686b6d14f', 'b3fcc554-9c14-5843-8b2c-e969b9170a3e', 'Yes', 0),
  ('ec71348e-de28-5ada-a88e-6f1c69856249', '9660256f-62b4-5f99-93fe-b16686b6d14f', 'b3fcc554-9c14-5843-8b2c-e969b9170a3e', 'No', 1),
  ('b7dc26c3-af83-59ee-9acd-0727380eb978', '9660256f-62b4-5f99-93fe-b16686b6d14f', '67b506a7-f626-539d-85f4-a2045b1ef5af', 'Trustworthy', 0),
  ('b0f5285a-e97e-5949-93e3-193c90061f54', '9660256f-62b4-5f99-93fe-b16686b6d14f', '67b506a7-f626-539d-85f4-a2045b1ef5af', 'Playful', 1),
  ('cd95be97-ad15-538a-b401-0f009438fa87', '9660256f-62b4-5f99-93fe-b16686b6d14f', '67b506a7-f626-539d-85f4-a2045b1ef5af', 'Premium', 2),
  ('f8d3b0ae-f828-5be1-bfb3-ed2108fb5abb', '9660256f-62b4-5f99-93fe-b16686b6d14f', '67b506a7-f626-539d-85f4-a2045b1ef5af', 'Bold', 3),
  ('3aacbbf1-c1ae-5bd6-a1cb-53ac23b877d9', '9660256f-62b4-5f99-93fe-b16686b6d14f', '67b506a7-f626-539d-85f4-a2045b1ef5af', 'Calm', 4);
insert into public.brief_visual_examples (id, service_id, question_id, label, display_order) values
  ('f7d4c457-830a-5f85-860d-79e611db5780', '9660256f-62b4-5f99-93fe-b16686b6d14f', '1ac33a0a-dce1-551e-bf38-6295cae495bf', 'Wordmark: the name set in a distinctive typeface', 0),
  ('0b1f4549-85da-558b-b160-adb87b50406b', '9660256f-62b4-5f99-93fe-b16686b6d14f', '1ac33a0a-dce1-551e-bf38-6295cae495bf', 'Lettermark: initials as a compact symbol', 1),
  ('4adbf014-fc63-5228-9200-8e5d344cdb90', '9660256f-62b4-5f99-93fe-b16686b6d14f', '1ac33a0a-dce1-551e-bf38-6295cae495bf', 'Emblem: name enclosed in a badge or crest', 2),
  ('3e58fe46-765f-579e-ab15-7580ac811ecf', '9660256f-62b4-5f99-93fe-b16686b6d14f', '1ac33a0a-dce1-551e-bf38-6295cae495bf', 'Abstract mark: a geometric symbol beside the name', 3);

-- Webflow Build
insert into public.services (id, creative_id, category_id, name, slug, short_description, detailed_description, currency, pricing_mode, base_amount_minor, revision_kind, revision_count, additional_revision_amount_minor, commitment_mode, commitment_bps, terms_content, brief_intro, terms_version, terms_updated_at, lifecycle, moderation, display_order, created_at, updated_at, published_at) values
  ('911ce97e-f1ea-5810-9ebd-ccb251560c79', '8c5e56bb-84ee-5815-9869-7ba60a090edc', 'fa9d9790-1b21-5ba7-8160-1a10bea3f428', 'Webflow Build', 'webflow-build', 'Your approved design, built in Webflow with a CMS your team can edit.', null, 'USD', 'FIXED', 180000, 'FIXED', 1, null, 'NONE', null, 'Payment is due on delivery. No commitment payment is needed to start.', null, 1, '2026-09-11T09:00:00.000Z', 'PUBLISHED', 'NORMAL', 1, '2026-08-17T09:00:00.000Z', '2026-08-27T09:00:00.000Z', '2026-08-22T09:00:00.000Z');
insert into public.service_deliverables (id, service_id, package_id, name, description, display_order) values
  ('2263cf33-3cba-5e10-8f57-fb4b809dd8be', '911ce97e-f1ea-5810-9ebd-ccb251560c79', null, 'Webflow site', null, 1);
insert into public.service_delivery_options (id, service_id, label, is_standard, modifier_kind, modifier_amount_minor, modifier_bps, turnaround_value, turnaround_unit, display_order) values
  ('30141d1b-5bfe-52c8-a364-3a192e37594a', '911ce97e-f1ea-5810-9ebd-ccb251560c79', 'Standard', true, null, null, null, 15, 'BUSINESS_DAYS', 0);
insert into public.service_charges (id, service_id, label, modifier_kind, modifier_amount_minor, modifier_bps, display_order) values
  ('19f70e12-0a1a-58c6-828d-93c675ad74d1', '911ce97e-f1ea-5810-9ebd-ccb251560c79', 'VAT 7.5%', 'PERCENT', null, 750, 0);
insert into public.brief_sections (id, service_id, title, intro, display_order) values
  ('9b545b44-bf50-563b-971c-b855d5e7ea55', '911ce97e-f1ea-5810-9ebd-ccb251560c79', 'About the Project', null, 0);
insert into public.brief_questions (id, service_id, section_id, type, label, description, guidance, required, allow_multiple, condition_source_question_id, condition_equals, display_order) values
  ('1fdc5ad2-d1de-599a-a7ed-1fd5ba87a1c5', '911ce97e-f1ea-5810-9ebd-ccb251560c79', '9b545b44-bf50-563b-971c-b855d5e7ea55', 'LONG_TEXT', 'What should this Project achieve?', null, null, true, false, null, null, 0),
  ('58ec02c2-44d0-517f-a147-c9bb1f6353a1', '911ce97e-f1ea-5810-9ebd-ccb251560c79', '9b545b44-bf50-563b-971c-b855d5e7ea55', 'URL', 'Link to anything relevant', null, null, false, false, null, null, 1);

-- Website Copy
insert into public.services (id, creative_id, category_id, name, slug, short_description, detailed_description, currency, pricing_mode, base_amount_minor, revision_kind, revision_count, additional_revision_amount_minor, commitment_mode, commitment_bps, terms_content, brief_intro, terms_version, terms_updated_at, lifecycle, moderation, display_order, created_at, updated_at, published_at) values
  ('7d5c4cd0-797a-5843-a67e-7a729619e419', '13f3be7b-23e9-5c74-9250-1c2926062136', '72d2ff66-96e5-55ae-af89-d70dda832ebe', 'Website Copy', 'website-copy', 'Homepage and core page copy written from a short interview.', null, 'GBP', 'FIXED', 90000, 'FIXED', 2, null, 'CREATIVE_DEFAULT', null, 'Work starts once the commitment payment is confirmed and the Project is started on Modgeto.

Revision rounds are counted per Deliverable. Extra rounds are quoted separately.

Final files are delivered after the full Project total is paid outside Modgeto.

Either party can end the Project with written notice. Work completed so far is billed.', null, 1, '2026-09-11T09:00:00.000Z', 'PUBLISHED', 'NORMAL', 1, '2026-05-04T09:00:00.000Z', '2026-05-14T09:00:00.000Z', '2026-05-14T09:00:00.000Z');
insert into public.service_deliverables (id, service_id, package_id, name, description, display_order) values
  ('e70f992b-a007-5de6-b3ef-923b7239a90b', '7d5c4cd0-797a-5843-a67e-7a729619e419', null, 'Copy for five pages', null, 1);
insert into public.service_delivery_options (id, service_id, label, is_standard, modifier_kind, modifier_amount_minor, modifier_bps, turnaround_value, turnaround_unit, display_order) values
  ('7995dedd-2ebb-59b3-b792-aaaffcb63a04', '7d5c4cd0-797a-5843-a67e-7a729619e419', 'Standard', true, null, null, null, 10, 'BUSINESS_DAYS', 0);
insert into public.service_payment_methods (service_id, creative_id, payment_method_id) values
  ('7d5c4cd0-797a-5843-a67e-7a729619e419', '13f3be7b-23e9-5c74-9250-1c2926062136', 'ce69abb9-0efa-5eee-b5f8-d40670abe9d5');
insert into public.brief_sections (id, service_id, title, intro, display_order) values
  ('5c25f515-2062-536f-837a-3a839d121353', '7d5c4cd0-797a-5843-a67e-7a729619e419', 'About the Project', null, 0);
insert into public.brief_questions (id, service_id, section_id, type, label, description, guidance, required, allow_multiple, condition_source_question_id, condition_equals, display_order) values
  ('f8e57955-8ef3-50ec-9f29-049215c1e766', '7d5c4cd0-797a-5843-a67e-7a729619e419', '5c25f515-2062-536f-837a-3a839d121353', 'LONG_TEXT', 'What should this Project achieve?', null, null, true, false, null, null, 0),
  ('88dddc2e-04b8-5851-826f-723e604ac637', '7d5c4cd0-797a-5843-a67e-7a729619e419', '5c25f515-2062-536f-837a-3a839d121353', 'URL', 'Link to anything relevant', null, null, false, false, null, null, 1);

-- Logo Animation
insert into public.services (id, creative_id, category_id, name, slug, short_description, detailed_description, currency, pricing_mode, base_amount_minor, revision_kind, revision_count, additional_revision_amount_minor, commitment_mode, commitment_bps, terms_content, brief_intro, terms_version, terms_updated_at, lifecycle, moderation, display_order, created_at, updated_at, published_at) values
  ('ba08707f-92ef-5544-806a-5d5c31ce164c', '29120c55-cd20-5522-9ccc-f13085c88739', '6029d0b8-cfc2-50ad-8394-884c665cf1d6', 'Logo Animation', 'logo-animation', 'A five-second animated logo for intros and social.', null, 'EUR', 'FIXED', 60000, 'FIXED', 2, null, 'NONE', null, 'Work starts once the commitment payment is confirmed and the Project is started on Modgeto.

Revision rounds are counted per Deliverable. Extra rounds are quoted separately.

Final files are delivered after the full Project total is paid outside Modgeto.

Either party can end the Project with written notice. Work completed so far is billed.', null, 1, '2026-09-11T09:00:00.000Z', 'PUBLISHED', 'NORMAL', 1, '2026-06-18T09:00:00.000Z', '2026-06-28T09:00:00.000Z', '2026-06-23T09:00:00.000Z');
insert into public.service_deliverables (id, service_id, package_id, name, description, display_order) values
  ('97370281-020b-5247-8702-bfacdc47a707', 'ba08707f-92ef-5544-806a-5d5c31ce164c', null, 'Animated logo files', null, 1);
insert into public.service_delivery_options (id, service_id, label, is_standard, modifier_kind, modifier_amount_minor, modifier_bps, turnaround_value, turnaround_unit, display_order) values
  ('00bf5be8-e16a-51fb-818e-152dfd88abcc', 'ba08707f-92ef-5544-806a-5d5c31ce164c', 'Standard', true, null, null, null, 1, 'WEEKS', 0);
insert into public.brief_sections (id, service_id, title, intro, display_order) values
  ('28e8ae81-fcf0-57f9-a90f-725247bc4c64', 'ba08707f-92ef-5544-806a-5d5c31ce164c', 'About the Project', null, 0);
insert into public.brief_questions (id, service_id, section_id, type, label, description, guidance, required, allow_multiple, condition_source_question_id, condition_equals, display_order) values
  ('f7f75af1-4cbe-5fa3-811b-6f85a62f700a', 'ba08707f-92ef-5544-806a-5d5c31ce164c', '28e8ae81-fcf0-57f9-a90f-725247bc4c64', 'LONG_TEXT', 'What should this Project achieve?', null, null, true, false, null, null, 0),
  ('74ed29fd-4946-5cad-a78f-ff4915dc6272', 'ba08707f-92ef-5544-806a-5d5c31ce164c', '28e8ae81-fcf0-57f9-a90f-725247bc4c64', 'URL', 'Link to anything relevant', null, null, false, false, null, null, 1);

-- UX Audit
insert into public.services (id, creative_id, category_id, name, slug, short_description, detailed_description, currency, pricing_mode, base_amount_minor, revision_kind, revision_count, additional_revision_amount_minor, commitment_mode, commitment_bps, terms_content, brief_intro, terms_version, terms_updated_at, lifecycle, moderation, display_order, created_at, updated_at, published_at) values
  ('a60bd8f6-68e4-5443-919b-ee6ea81dae55', '01e09869-7054-5f09-955c-0b7e3c98b639', '6f9f928c-6231-517a-9e5a-4a7e6b1560bc', 'UX Audit', 'ux-audit', 'A prioritised review of your product''s key flows.', null, 'USD', 'FIXED', 120000, 'NONE', null, null, 'NONE', null, 'Work starts once the commitment payment is confirmed and the Project is started on Modgeto.

Revision rounds are counted per Deliverable. Extra rounds are quoted separately.

Final files are delivered after the full Project total is paid outside Modgeto.

Either party can end the Project with written notice. Work completed so far is billed.', null, 1, '2026-09-11T09:00:00.000Z', 'DRAFT', 'NORMAL', 1, '2026-10-21T09:00:00.000Z', '2026-10-31T09:00:00.000Z', null);
insert into public.service_deliverables (id, service_id, package_id, name, description, display_order) values
  ('31ebede0-6a96-5c1a-ae77-e2c371c3c0b2', 'a60bd8f6-68e4-5443-919b-ee6ea81dae55', null, 'Audit report', null, 1);
insert into public.service_delivery_options (id, service_id, label, is_standard, modifier_kind, modifier_amount_minor, modifier_bps, turnaround_value, turnaround_unit, display_order) values
  ('13203338-a85e-53f9-9198-859ac6e2caa4', 'a60bd8f6-68e4-5443-919b-ee6ea81dae55', 'Standard', true, null, null, null, 2, 'WEEKS', 0);
insert into public.brief_sections (id, service_id, title, intro, display_order) values
  ('999d7e5a-94bd-54b8-990e-32d62356dcbc', 'a60bd8f6-68e4-5443-919b-ee6ea81dae55', 'About the Project', null, 0);
insert into public.brief_questions (id, service_id, section_id, type, label, description, guidance, required, allow_multiple, condition_source_question_id, condition_equals, display_order) values
  ('cb4fcf5a-6f55-577f-83b9-1b38282f5521', 'a60bd8f6-68e4-5443-919b-ee6ea81dae55', '999d7e5a-94bd-54b8-990e-32d62356dcbc', 'LONG_TEXT', 'What should this Project achieve?', null, null, true, false, null, null, 0),
  ('8bdffcd4-62c7-54b6-ac51-39372a5b2fc9', 'a60bd8f6-68e4-5443-919b-ee6ea81dae55', '999d7e5a-94bd-54b8-990e-32d62356dcbc', 'URL', 'Link to anything relevant', null, null, false, false, null, null, 1);

-- Landing Page Design
insert into public.services (id, creative_id, category_id, name, slug, short_description, detailed_description, currency, pricing_mode, base_amount_minor, revision_kind, revision_count, additional_revision_amount_minor, commitment_mode, commitment_bps, terms_content, brief_intro, terms_version, terms_updated_at, lifecycle, moderation, display_order, created_at, updated_at, published_at) values
  ('8b4b61fc-7514-58d1-8b71-92bbf1511b7a', '50e94055-90c1-5e55-9d75-1fefdfc9dfb9', '6f9f928c-6231-517a-9e5a-4a7e6b1560bc', 'Landing Page Design', 'landing-page-design', 'A conversion-focused landing page, designed and ready to build.', null, 'NGN', 'STARTING_FROM', 30000000, 'FIXED', 2, null, 'CUSTOM', 4000, 'Work starts once the commitment payment is confirmed and the Project is started on Modgeto.

Revision rounds are counted per Deliverable. Extra rounds are quoted separately.

Final files are delivered after the full Project total is paid outside Modgeto.

Either party can end the Project with written notice. Work completed so far is billed.', null, 1, '2026-09-11T09:00:00.000Z', 'PUBLISHED', 'NORMAL', 2, '2026-08-17T09:00:00.000Z', '2026-08-27T09:00:00.000Z', '2026-08-22T09:00:00.000Z');
insert into public.service_addons (id, service_id, name, description, amount_minor, allows_quantity, minimum_quantity, maximum_quantity, active, display_order) values
  ('aee6fd5b-9549-502e-846d-be3e12c6268f', '8b4b61fc-7514-58d1-8b71-92bbf1511b7a', 'Copywriting', null, 6000000, false, null, null, true, 1),
  ('c2d7a7ee-b7dd-5f16-b50d-cfbabe8a1d49', '8b4b61fc-7514-58d1-8b71-92bbf1511b7a', 'Extra page', 'Priced per page.', 4000000, true, 1, 5, true, 2);
insert into public.service_deliverables (id, service_id, package_id, name, description, display_order) values
  ('444de8da-f1bd-5b4e-9050-abbaad166c48', '8b4b61fc-7514-58d1-8b71-92bbf1511b7a', null, 'Responsive page design', 'Mobile, tablet and desktop.', 1),
  ('8e437356-d85b-59b8-aa35-4647fbeff28a', '8b4b61fc-7514-58d1-8b71-92bbf1511b7a', null, 'Developer handoff', null, 2);
insert into public.service_option_groups (id, service_id, label, selection_mode, required, display_order) values
  ('0edcfcad-4286-5390-ac9d-79df1372d68d', '8b4b61fc-7514-58d1-8b71-92bbf1511b7a', 'Website platform or tool', 'SINGLE', true, 0);
insert into public.service_options (id, service_id, option_group_id, label, price_modifier_minor, display_order) values
  ('a77d5f38-919b-58af-87d1-326e096a3ecb', '8b4b61fc-7514-58d1-8b71-92bbf1511b7a', '0edcfcad-4286-5390-ac9d-79df1372d68d', 'Figma', 0, 0),
  ('31cb49a3-a409-5a5e-b100-61d9213faae2', '8b4b61fc-7514-58d1-8b71-92bbf1511b7a', '0edcfcad-4286-5390-ac9d-79df1372d68d', 'Webflow', 15000000, 1),
  ('4cb34cc2-02bf-56a6-a3e0-8a2c09fae043', '8b4b61fc-7514-58d1-8b71-92bbf1511b7a', '0edcfcad-4286-5390-ac9d-79df1372d68d', 'Framer', 12000000, 2),
  ('80e0150b-39ca-5937-b5bb-d2ffa4e51b23', '8b4b61fc-7514-58d1-8b71-92bbf1511b7a', '0edcfcad-4286-5390-ac9d-79df1372d68d', 'WordPress', 18000000, 3),
  ('35730148-055c-54f7-ac1b-fab3eae9f75b', '8b4b61fc-7514-58d1-8b71-92bbf1511b7a', '0edcfcad-4286-5390-ac9d-79df1372d68d', 'I''m not sure, recommend one', 0, 4);
insert into public.service_delivery_options (id, service_id, label, is_standard, modifier_kind, modifier_amount_minor, modifier_bps, turnaround_value, turnaround_unit, display_order) values
  ('0d03c477-ee52-5ca4-b698-73784e1492af', '8b4b61fc-7514-58d1-8b71-92bbf1511b7a', 'Standard', true, null, null, null, 2, 'WEEKS', 0);
insert into public.service_payment_methods (service_id, creative_id, payment_method_id) values
  ('8b4b61fc-7514-58d1-8b71-92bbf1511b7a', '50e94055-90c1-5e55-9d75-1fefdfc9dfb9', '46e023ae-891e-5df7-8426-56207b37f6da');
insert into public.brief_sections (id, service_id, title, intro, display_order) values
  ('a3f56808-e91f-5e5c-8a40-333cdaf20469', '8b4b61fc-7514-58d1-8b71-92bbf1511b7a', 'About the Project', null, 0);
insert into public.brief_questions (id, service_id, section_id, type, label, description, guidance, required, allow_multiple, condition_source_question_id, condition_equals, display_order) values
  ('be4eea89-7ae5-509a-905a-504a21d035ce', '8b4b61fc-7514-58d1-8b71-92bbf1511b7a', 'a3f56808-e91f-5e5c-8a40-333cdaf20469', 'LONG_TEXT', 'What should this Project achieve?', null, null, true, false, null, null, 0),
  ('de59f0c3-6b65-59f1-aab3-1222d1be188e', '8b4b61fc-7514-58d1-8b71-92bbf1511b7a', 'a3f56808-e91f-5e5c-8a40-333cdaf20469', 'URL', 'Link to anything relevant', null, null, false, false, null, null, 1);

-- Case Study
insert into public.services (id, creative_id, category_id, name, slug, short_description, detailed_description, currency, pricing_mode, base_amount_minor, revision_kind, revision_count, additional_revision_amount_minor, commitment_mode, commitment_bps, terms_content, brief_intro, terms_version, terms_updated_at, lifecycle, moderation, display_order, created_at, updated_at, published_at) values
  ('df460e9f-293a-58c5-a275-35eb3d79f6ce', '13f3be7b-23e9-5c74-9250-1c2926062136', '72d2ff66-96e5-55ae-af89-d70dda832ebe', 'Case Study', 'case-study', 'A customer story written from one interview.', null, 'GBP', 'FIXED', 45000, 'FIXED', 1, null, 'CREATIVE_DEFAULT', null, 'Work starts once the commitment payment is confirmed and the Project is started on Modgeto.

Revision rounds are counted per Deliverable. Extra rounds are quoted separately.

Final files are delivered after the full Project total is paid outside Modgeto.

Either party can end the Project with written notice. Work completed so far is billed.', null, 1, '2026-09-11T09:00:00.000Z', 'PUBLISHED', 'PLATFORM_DISABLED', 2, '2026-05-19T09:00:00.000Z', '2026-05-29T09:00:00.000Z', '2026-05-24T09:00:00.000Z');
insert into public.service_deliverables (id, service_id, package_id, name, description, display_order) values
  ('b7f08e83-ebcf-58d0-b0f0-9b79658cd727', 'df460e9f-293a-58c5-a275-35eb3d79f6ce', null, 'Case study article', null, 1);
insert into public.service_delivery_options (id, service_id, label, is_standard, modifier_kind, modifier_amount_minor, modifier_bps, turnaround_value, turnaround_unit, display_order) values
  ('4c7d8b5c-7b2a-52d1-b93e-f95fd7f9143a', 'df460e9f-293a-58c5-a275-35eb3d79f6ce', 'Standard', true, null, null, null, 7, 'BUSINESS_DAYS', 0);
insert into public.service_payment_methods (service_id, creative_id, payment_method_id) values
  ('df460e9f-293a-58c5-a275-35eb3d79f6ce', '13f3be7b-23e9-5c74-9250-1c2926062136', 'ce69abb9-0efa-5eee-b5f8-d40670abe9d5');
insert into public.brief_sections (id, service_id, title, intro, display_order) values
  ('35caef4b-283c-53ee-8eb2-2ee99d41efb0', 'df460e9f-293a-58c5-a275-35eb3d79f6ce', 'About the Project', null, 0);
insert into public.brief_questions (id, service_id, section_id, type, label, description, guidance, required, allow_multiple, condition_source_question_id, condition_equals, display_order) values
  ('4160ac9a-2e15-5ca1-92f8-8c9353f794d2', 'df460e9f-293a-58c5-a275-35eb3d79f6ce', '35caef4b-283c-53ee-8eb2-2ee99d41efb0', 'LONG_TEXT', 'What should this Project achieve?', null, null, true, false, null, null, 0),
  ('40fb85f8-1d1b-59c4-894f-c0a0c463efe4', 'df460e9f-293a-58c5-a275-35eb3d79f6ce', '35caef4b-283c-53ee-8eb2-2ee99d41efb0', 'URL', 'Link to anything relevant', null, null, false, false, null, null, 1);

-- Design Retainer
insert into public.services (id, creative_id, category_id, name, slug, short_description, detailed_description, currency, pricing_mode, base_amount_minor, revision_kind, revision_count, additional_revision_amount_minor, commitment_mode, commitment_bps, terms_content, brief_intro, terms_version, terms_updated_at, lifecycle, moderation, display_order, created_at, updated_at, published_at) values
  ('1715e56b-f34d-531c-8362-8031ba48984d', '50e94055-90c1-5e55-9d75-1fefdfc9dfb9', '6f9f928c-6231-517a-9e5a-4a7e6b1560bc', 'Design Retainer', 'design-retainer', 'Ongoing design support, scoped and priced to your roadmap.', null, 'NGN', 'CUSTOM_QUOTE', null, 'UNLIMITED', null, null, 'CUSTOM', 3000, 'Work starts once the commitment payment is confirmed and the Project is started on Modgeto.

Revision rounds are counted per Deliverable. Extra rounds are quoted separately.

Final files are delivered after the full Project total is paid outside Modgeto.

Either party can end the Project with written notice. Work completed so far is billed.', null, 1, '2026-09-11T09:00:00.000Z', 'PUBLISHED', 'NORMAL', 3, '2026-09-06T09:00:00.000Z', '2026-09-16T09:00:00.000Z', '2026-09-11T09:00:00.000Z');
insert into public.service_delivery_options (id, service_id, label, is_standard, modifier_kind, modifier_amount_minor, modifier_bps, turnaround_value, turnaround_unit, display_order) values
  ('0277e334-b5c8-5d04-9d51-d58094c77b37', '1715e56b-f34d-531c-8362-8031ba48984d', 'Monthly', true, null, null, null, 4, 'WEEKS', 0);
insert into public.service_payment_methods (service_id, creative_id, payment_method_id) values
  ('1715e56b-f34d-531c-8362-8031ba48984d', '50e94055-90c1-5e55-9d75-1fefdfc9dfb9', '46e023ae-891e-5df7-8426-56207b37f6da'),
  ('1715e56b-f34d-531c-8362-8031ba48984d', '50e94055-90c1-5e55-9d75-1fefdfc9dfb9', '33f7bb8b-1368-5182-bb15-09580d259a1f');
insert into public.brief_sections (id, service_id, title, intro, display_order) values
  ('e435a7f2-470f-5030-ac3a-df9d8efdec7d', '1715e56b-f34d-531c-8362-8031ba48984d', 'About the Project', null, 0);
insert into public.brief_questions (id, service_id, section_id, type, label, description, guidance, required, allow_multiple, condition_source_question_id, condition_equals, display_order) values
  ('34fd4efe-8f66-5bf2-ad48-edab1cac31be', '1715e56b-f34d-531c-8362-8031ba48984d', 'e435a7f2-470f-5030-ac3a-df9d8efdec7d', 'LONG_TEXT', 'What should this Project achieve?', null, null, true, false, null, null, 0),
  ('d31ca720-4699-5efb-93c8-08c1711791a2', '1715e56b-f34d-531c-8362-8031ba48984d', 'e435a7f2-470f-5030-ac3a-df9d8efdec7d', 'URL', 'Link to anything relevant', null, null, false, false, null, null, 1);

-- Social Media Kit
insert into public.services (id, creative_id, category_id, name, slug, short_description, detailed_description, currency, pricing_mode, base_amount_minor, revision_kind, revision_count, additional_revision_amount_minor, commitment_mode, commitment_bps, terms_content, brief_intro, terms_version, terms_updated_at, lifecycle, moderation, display_order, created_at, updated_at, published_at) values
  ('748efa2a-5b04-57b9-9bce-ba5b500483db', '50e94055-90c1-5e55-9d75-1fefdfc9dfb9', '6f9f928c-6231-517a-9e5a-4a7e6b1560bc', 'Social Media Kit', 'social-media-kit', 'On-brand post designs, priced per post.', null, 'NGN', 'QUANTITY', null, 'FIXED', 1, null, 'NONE', null, 'Work starts once the commitment payment is confirmed and the Project is started on Modgeto.

Revision rounds are counted per Deliverable. Extra rounds are quoted separately.

Final files are delivered after the full Project total is paid outside Modgeto.

Either party can end the Project with written notice. Work completed so far is billed.', null, 1, '2026-09-11T09:00:00.000Z', 'UNAVAILABLE', 'NORMAL', 4, '2026-09-16T09:00:00.000Z', '2026-09-26T09:00:00.000Z', '2026-09-21T09:00:00.000Z');
insert into public.service_deliverables (id, service_id, package_id, name, description, display_order) values
  ('fc8a2833-6db3-5086-9dcf-d075ec078241', '748efa2a-5b04-57b9-9bce-ba5b500483db', null, 'Post designs', null, 1);
insert into public.service_quantity_rules (id, service_id, unit_name, unit_amount_minor, minimum, maximum, default_quantity, display_order) values
  ('c91d7cba-a1c9-5a56-b54f-0aa2925294fa', '748efa2a-5b04-57b9-9bce-ba5b500483db', 'Post design', 1500000, 5, 30, 10, 0);
insert into public.service_delivery_options (id, service_id, label, is_standard, modifier_kind, modifier_amount_minor, modifier_bps, turnaround_value, turnaround_unit, display_order) values
  ('9ecfd5e1-dfda-5a93-be26-deec4beb5990', '748efa2a-5b04-57b9-9bce-ba5b500483db', 'Standard', true, null, null, null, 10, 'BUSINESS_DAYS', 0);
insert into public.brief_sections (id, service_id, title, intro, display_order) values
  ('306eb5ad-29da-5b10-909c-b6f02a317cfc', '748efa2a-5b04-57b9-9bce-ba5b500483db', 'About the Project', null, 0);
insert into public.brief_questions (id, service_id, section_id, type, label, description, guidance, required, allow_multiple, condition_source_question_id, condition_equals, display_order) values
  ('aa110031-fd4a-523a-9075-7e7310a18b8c', '748efa2a-5b04-57b9-9bce-ba5b500483db', '306eb5ad-29da-5b10-909c-b6f02a317cfc', 'LONG_TEXT', 'What should this Project achieve?', null, null, true, false, null, null, 0),
  ('9e303c64-afb9-5b98-a4c0-ac13ba5ed9ea', '748efa2a-5b04-57b9-9bce-ba5b500483db', '306eb5ad-29da-5b10-909c-b6f02a317cfc', 'URL', 'Link to anything relevant', null, null, false, false, null, null, 1);

-- Logo Refresh
insert into public.services (id, creative_id, category_id, name, slug, short_description, detailed_description, currency, pricing_mode, base_amount_minor, revision_kind, revision_count, additional_revision_amount_minor, commitment_mode, commitment_bps, terms_content, brief_intro, terms_version, terms_updated_at, lifecycle, moderation, display_order, created_at, updated_at, published_at) values
  ('f03cb55d-e90e-5084-996a-ed8e4eb7c41f', '50e94055-90c1-5e55-9d75-1fefdfc9dfb9', '6f9f928c-6231-517a-9e5a-4a7e6b1560bc', 'Logo Refresh', 'logo-refresh', 'Modernise your existing logo without losing recognition.', null, 'NGN', 'FIXED', 18000000, 'FIXED', 2, null, 'CREATIVE_DEFAULT', null, '', null, 1, '2026-09-11T09:00:00.000Z', 'DRAFT', 'NORMAL', 5, '2026-11-05T09:00:00.000Z', '2026-11-09T09:00:00.000Z', null);
insert into public.service_deliverables (id, service_id, package_id, name, description, display_order) values
  ('e2f303cc-f8a6-58ae-be65-501710370edf', 'f03cb55d-e90e-5084-996a-ed8e4eb7c41f', null, 'Refreshed logo', null, 1);
insert into public.service_delivery_options (id, service_id, label, is_standard, modifier_kind, modifier_amount_minor, modifier_bps, turnaround_value, turnaround_unit, display_order) values
  ('7e9224d1-be50-56de-8cd3-90782d5ff4ff', 'f03cb55d-e90e-5084-996a-ed8e4eb7c41f', 'Standard', true, null, null, null, 10, 'BUSINESS_DAYS', 0);
insert into public.service_payment_methods (service_id, creative_id, payment_method_id) values
  ('f03cb55d-e90e-5084-996a-ed8e4eb7c41f', '50e94055-90c1-5e55-9d75-1fefdfc9dfb9', '46e023ae-891e-5df7-8426-56207b37f6da');

-- Pitch Deck Design
insert into public.services (id, creative_id, category_id, name, slug, short_description, detailed_description, currency, pricing_mode, base_amount_minor, revision_kind, revision_count, additional_revision_amount_minor, commitment_mode, commitment_bps, terms_content, brief_intro, terms_version, terms_updated_at, lifecycle, moderation, display_order, created_at, updated_at, published_at) values
  ('9e27e4ea-71e6-5667-8908-f333e81aa5c0', '50e94055-90c1-5e55-9d75-1fefdfc9dfb9', '6f9f928c-6231-517a-9e5a-4a7e6b1560bc', 'Pitch Deck Design', 'pitch-deck-design', 'An investor deck that tells your story in twelve slides.', null, 'NGN', 'FIXED', 22000000, 'FIXED', 2, null, 'CREATIVE_DEFAULT', null, 'Work starts once the commitment payment is confirmed and the Project is started on Modgeto.

Revision rounds are counted per Deliverable. Extra rounds are quoted separately.

Final files are delivered after the full Project total is paid outside Modgeto.

Either party can end the Project with written notice. Work completed so far is billed.', null, 1, '2026-09-11T09:00:00.000Z', 'SUBSCRIPTION_INACTIVE', 'NORMAL', 6, '2026-08-07T09:00:00.000Z', '2026-08-17T09:00:00.000Z', '2026-08-12T09:00:00.000Z');
insert into public.service_deliverables (id, service_id, package_id, name, description, display_order) values
  ('48bb6d7f-906f-5b66-9580-0a1593f21928', '9e27e4ea-71e6-5667-8908-f333e81aa5c0', null, '12-slide deck', null, 1);
insert into public.service_delivery_options (id, service_id, label, is_standard, modifier_kind, modifier_amount_minor, modifier_bps, turnaround_value, turnaround_unit, display_order) values
  ('97f791fd-158e-518f-aa74-7b1cf551fd14', '9e27e4ea-71e6-5667-8908-f333e81aa5c0', 'Standard', true, null, null, null, 2, 'WEEKS', 0);
insert into public.service_payment_methods (service_id, creative_id, payment_method_id) values
  ('9e27e4ea-71e6-5667-8908-f333e81aa5c0', '50e94055-90c1-5e55-9d75-1fefdfc9dfb9', '46e023ae-891e-5df7-8426-56207b37f6da');
insert into public.brief_sections (id, service_id, title, intro, display_order) values
  ('a30a8c4c-d467-53e9-a5c1-c177a42536a8', '9e27e4ea-71e6-5667-8908-f333e81aa5c0', 'About the Project', null, 0);
insert into public.brief_questions (id, service_id, section_id, type, label, description, guidance, required, allow_multiple, condition_source_question_id, condition_equals, display_order) values
  ('6ad35ade-e6d3-5861-bcfb-189e4215ffa9', '9e27e4ea-71e6-5667-8908-f333e81aa5c0', 'a30a8c4c-d467-53e9-a5c1-c177a42536a8', 'LONG_TEXT', 'What should this Project achieve?', null, null, true, false, null, null, 0),
  ('8229248f-27a1-5d45-9513-fe603b03ae20', '9e27e4ea-71e6-5667-8908-f333e81aa5c0', 'a30a8c4c-d467-53e9-a5c1-c177a42536a8', 'URL', 'Link to anything relevant', null, null, false, false, null, null, 1);

-- Business Cards
insert into public.services (id, creative_id, category_id, name, slug, short_description, detailed_description, currency, pricing_mode, base_amount_minor, revision_kind, revision_count, additional_revision_amount_minor, commitment_mode, commitment_bps, terms_content, brief_intro, terms_version, terms_updated_at, lifecycle, moderation, display_order, created_at, updated_at, published_at) values
  ('296bd878-3bac-5a6d-bcee-e91a1e8bf423', '50e94055-90c1-5e55-9d75-1fefdfc9dfb9', '6f9f928c-6231-517a-9e5a-4a7e6b1560bc', 'Business Cards', 'business-cards', 'Retired Service kept for its Request history.', null, 'NGN', 'FIXED', 4000000, 'NONE', null, null, 'NONE', null, 'Work starts once the commitment payment is confirmed and the Project is started on Modgeto.

Revision rounds are counted per Deliverable. Extra rounds are quoted separately.

Final files are delivered after the full Project total is paid outside Modgeto.

Either party can end the Project with written notice. Work completed so far is billed.', null, 1, '2026-09-11T09:00:00.000Z', 'ARCHIVED', 'NORMAL', 7, '2026-07-17T09:00:00.000Z', '2026-07-27T09:00:00.000Z', '2026-07-18T09:00:00.000Z');
insert into public.service_deliverables (id, service_id, package_id, name, description, display_order) values
  ('ed6b8901-07ea-59f0-989c-cc6fac13a9a2', '296bd878-3bac-5a6d-bcee-e91a1e8bf423', null, 'Card design', null, 1);
insert into public.service_delivery_options (id, service_id, label, is_standard, modifier_kind, modifier_amount_minor, modifier_bps, turnaround_value, turnaround_unit, display_order) values
  ('61d5528a-e6d1-5e7c-bb84-05b3c875fa66', '296bd878-3bac-5a6d-bcee-e91a1e8bf423', 'Standard', true, null, null, null, 5, 'BUSINESS_DAYS', 0);

-- Each Creative's chosen free Service.
update public.creative_profiles set selected_free_service_id = '9660256f-62b4-5f99-93fe-b16686b6d14f' where user_id = '50e94055-90c1-5e55-9d75-1fefdfc9dfb9';
update public.creative_profiles set selected_free_service_id = '911ce97e-f1ea-5810-9ebd-ccb251560c79' where user_id = '8c5e56bb-84ee-5815-9869-7ba60a090edc';
update public.creative_profiles set selected_free_service_id = '7d5c4cd0-797a-5843-a67e-7a729619e419' where user_id = '13f3be7b-23e9-5c74-9250-1c2926062136';
