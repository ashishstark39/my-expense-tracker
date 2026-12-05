-- One-off: set the category order shown in Add. Run once in Supabase -> SQL Editor.
update public.categories c
set sort_order = v.o
from (values
  ('Family household', 0),
  ('Blinkit', 1),
  ('Aayushi Personal', 2),
  ('Food (delivery and dining)', 3),
  ('Couple household', 4),
  ('Shopping common', 5),
  ('Ashish Personal', 6),
  ('Couple', 7),
  ('Investment', 8),
  ('Savings', 9)
) as v(n, o)
where c.name = v.n;
