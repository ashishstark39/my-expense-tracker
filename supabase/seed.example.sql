-- Run AFTER both auth users exist (Authentication -> Users).
-- Copy this file to supabase/seed.local.sql (git-ignored) and replace the two emails below.

do $$
declare
  ashish_email text := 'ashish@example.com';
  aayushi_email text := 'aayushi@example.com';
  ashish_uid uuid;
  aayushi_uid uuid;
  hid uuid;
  p_ashish uuid;
  p_aayushi uuid;
begin
  select id into ashish_uid from auth.users where lower(email) = lower(ashish_email);
  select id into aayushi_uid from auth.users where lower(email) = lower(aayushi_email);
  if ashish_uid is null or aayushi_uid is null then
    raise exception 'Create both auth users first (Authentication -> Users -> Add user).';
  end if;
  if exists (select 1 from public.household_members where user_id in (ashish_uid, aayushi_uid)) then
    raise exception 'Seed already applied for these users.';
  end if;

  insert into public.households (name) values ('Home') returning id into hid;
  insert into public.household_members (household_id, user_id)
    values (hid, ashish_uid), (hid, aayushi_uid);

  insert into public.people (household_id, name, color, sort_order)
    values (hid, 'Ashish', '#185FA5', 0) returning id into p_ashish;
  insert into public.people (household_id, name, color, sort_order)
    values (hid, 'Aayushi', '#BA7517', 1) returning id into p_aayushi;

  insert into public.categories (household_id, name, kind, color, icon, sort_order) values
    (hid, 'Family household',            'expense',    '#534AB7', 'home',         0),
    (hid, 'Blinkit',                     'expense',    '#EF9F27', 'basket',       1),
    (hid, 'Aayushi Personal',            'expense',    '#7F77DD', 'user',         2),
    (hid, 'Bills',                       'expense',    '#2A9D8F', 'bolt',         3),
    (hid, 'Food (delivery and dining)',  'expense',    '#D85A30', 'motorbike',    4),
    (hid, 'Couple household',            'expense',    '#993556', 'home',         5),
    (hid, 'Shopping common',             'expense',    '#378ADD', 'shopping-bag', 6),
    (hid, 'Ashish Personal',             'expense',    '#888780', 'user',         7),
    (hid, 'Couple',                      'expense',    '#D4537E', 'heart',        8),
    (hid, 'Other',                       'expense',    '#5F5E5A', 'tag',          9),
    (hid, 'Investment',                  'investment', '#1D9E75', 'trending-up',  10),
    (hid, 'Savings',                     'savings',    '#639922', 'pig-money',    11);

  insert into public.income_sources (household_id, name, person_id, expected_day, is_variable) values
    (hid, 'Ashish salary',     p_ashish,  5,    false),
    (hid, 'Aayushi salary',    p_aayushi, 30,   false),
    (hid, 'Aayushi incentive', p_aayushi, null, true),
    (hid, 'Other',             null,      null, false);
end $$;
