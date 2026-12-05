-- One-off: add a "Bills" category (if missing) and put it 4th in the category order.
-- Safe to run whether or not Bills already exists. Run in Supabase -> SQL Editor.
insert into public.categories (household_id, name, kind, color, icon, sort_order)
select id, 'Bills', 'expense', '#2A9D8F', 'bolt', 3 from public.households
where not exists (select 1 from public.categories where name = 'Bills');

update public.categories c
set sort_order = v.o
from (values
  ('Family household', 0),
  ('Blinkit', 1),
  ('Aayushi Personal', 2),
  ('Bills', 3),
  ('Food (delivery and dining)', 4),
  ('Couple household', 5),
  ('Shopping common', 6),
  ('Ashish Personal', 7),
  ('Couple', 8),
  ('Other', 9),
  ('Investment', 10),
  ('Savings', 11)
) as v(n, o)
where c.name = v.n;
