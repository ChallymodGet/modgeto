-- Local development seed only. Never run against production.
-- The launch category list is roadmap Q6; these placeholders match the fixtures.
insert into public.service_categories (name, display_order, active) values
  ('Design', 1, true),
  ('Development', 2, true),
  ('Writing', 3, true),
  ('Motion and Media', 4, true)
on conflict do nothing;
