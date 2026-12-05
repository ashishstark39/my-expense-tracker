-- One-off: add a "Bills" spending category before Other. Run once in Supabase -> SQL Editor.
do $$
begin
  if not exists (select 1 from public.categories where name = 'Bills') then
    update public.categories set sort_order = sort_order + 1 where sort_order >= 8;
    insert into public.categories (household_id, name, kind, color, icon, sort_order)
    select id, 'Bills', 'expense', '#2A9D8F', 'bolt', 8 from public.households;
  end if;
end $$;
