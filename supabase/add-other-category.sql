-- One-off: add an "Other" spending category (before Investment and Savings). Run once in Supabase -> SQL Editor.
do $$
begin
  if not exists (select 1 from public.categories where name = 'Other') then
    update public.categories set sort_order = sort_order + 1 where kind <> 'expense';
    insert into public.categories (household_id, name, kind, color, icon, sort_order)
    select id, 'Other', 'expense', '#5F5E5A', 'tag', 8 from public.households;
  end if;
end $$;
