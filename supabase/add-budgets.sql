-- One-off migration for an already-set-up database. Run once in Supabase -> SQL Editor.
-- Adds per-category monthly budgets and turns on realtime sync.

create table if not exists public.budgets (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  category_id uuid not null unique references public.categories(id) on delete cascade,
  monthly_amount numeric(12,2) not null check (monthly_amount > 0)
);
create index if not exists budgets_household_idx on public.budgets(household_id);

alter table public.budgets enable row level security;
drop policy if exists budgets_all on public.budgets;
create policy budgets_all on public.budgets
  for all to authenticated using (public.is_member(household_id)) with check (public.is_member(household_id));
grant select, insert, update, delete on public.budgets to authenticated;

do $$
declare t text;
begin
  foreach t in array array['transactions', 'categories', 'people', 'income_sources', 'budgets', 'households'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;
