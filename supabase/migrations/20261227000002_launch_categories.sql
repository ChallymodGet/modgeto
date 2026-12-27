-- Launch Service categories (D-073, resolves roadmap Q6). Every environment
-- gets them, not just local seeds; Admins can rename, reorder and hide them
-- later. Ids match the fixtures (fixtureUuid of "cat-…"). A name an Admin
-- already created is left as it is.
insert into public.service_categories (id, name, display_order, active) values
  ('6f9f928c-6231-517a-9e5a-4a7e6b1560bc', 'Design', 1, true),
  ('fa9d9790-1b21-5ba7-8160-1a10bea3f428', 'Development', 2, true),
  ('72d2ff66-96e5-55ae-af89-d70dda832ebe', 'Writing', 3, true),
  ('6029d0b8-cfc2-50ad-8394-884c665cf1d6', 'Motion and Media', 4, true),
  ('a907cbda-522c-5e53-bd91-34837426020d', 'Photography and Video', 5, true),
  ('1f88ee27-562e-5e15-ac0c-2fbb0eb9956a', 'Marketing', 6, true),
  ('67297940-c724-58a7-a1e9-d91f070c280a', 'Audio and Music', 7, true)
on conflict do nothing;
