-- One-off update for an already-seeded database. Run once in Supabase -> SQL Editor.
-- Renames keep existing transactions attached.

update public.categories set name = 'Ashish Personal', sort_order = 6 where name = 'Personal';
update public.categories set name = 'Shopping common', sort_order = 5 where name = 'Shopping';
update public.categories set name = 'Food (delivery and dining)', sort_order = 3 where name = 'Food delivery';
update public.categories set sort_order = 8 where name = 'Investment';
update public.categories set sort_order = 9 where name = 'Savings';

insert into public.categories (household_id, name, kind, color, icon, sort_order)
select h.id, v.name, 'expense', v.color, v.icon, v.sort_order
from public.households h
cross join (values
  ('Couple household',  '#993556', 'home',      2),
  ('Blinkit delivery',  '#EF9F27', 'basket',    4),
  ('Aayushi Personal',  '#7F77DD', 'user',      7)
) as v(name, color, icon, sort_order);
