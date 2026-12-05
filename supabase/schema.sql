-- My Expense Tracker schema. Run once in Supabase -> SQL Editor.

create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Home',
  savings_target_pct numeric(5,2) not null default 40,
  week_start text not null default 'monday' check (week_start in ('monday', 'sunday')),
  quarter_mode text not null default 'calendar' check (quarter_mode in ('calendar', 'indian_fy')),
  created_at timestamptz not null default now()
);

create table public.household_members (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key (household_id, user_id)
);
create index household_members_user_idx on public.household_members(user_id);

create table public.people (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,
  color text not null default '#185FA5',
  sort_order int not null default 0,
  user_id uuid references auth.users(id) on delete set null
);
create index people_household_idx on public.people(household_id);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,
  kind text not null default 'expense' check (kind in ('expense', 'investment', 'savings')),
  color text not null default '#888780',
  icon text not null default 'tag',
  sort_order int not null default 0,
  archived boolean not null default false
);
create index categories_household_idx on public.categories(household_id);

create table public.income_sources (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,
  person_id uuid references public.people(id) on delete set null,
  expected_day int check (expected_day between 1 and 31),
  is_variable boolean not null default false
);
create index income_sources_household_idx on public.income_sources(household_id);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  type text not null check (type in ('expense', 'credit')),
  amount numeric(12,2) not null check (amount > 0),
  date date not null default current_date,
  category_id uuid references public.categories(id) on delete restrict,
  income_source_id uuid references public.income_sources(id) on delete restrict,
  paid_by_person_id uuid references public.people(id) on delete set null,
  note text,
  photo_path text,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (
    (type = 'expense' and category_id is not null) or
    (type = 'credit' and income_source_id is not null)
  )
);
create index transactions_household_idx on public.transactions(household_id);
create index transactions_date_idx on public.transactions(household_id, date desc);

create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  category_id uuid not null unique references public.categories(id) on delete cascade,
  monthly_amount numeric(12,2) not null check (monthly_amount > 0)
);
create index budgets_household_idx on public.budgets(household_id);

-- Membership check used by every policy. SECURITY DEFINER avoids recursive RLS.
create or replace function public.is_member(hid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.household_members
    where household_id = hid and user_id = auth.uid()
  );
$$;

-- Row Level Security on every table.
alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.people enable row level security;
alter table public.categories enable row level security;
alter table public.income_sources enable row level security;
alter table public.transactions enable row level security;
alter table public.budgets enable row level security;

create policy households_select on public.households
  for select to authenticated using (public.is_member(id));
create policy households_update on public.households
  for update to authenticated using (public.is_member(id)) with check (public.is_member(id));

create policy members_select on public.household_members
  for select to authenticated using (public.is_member(household_id));

create policy people_all on public.people
  for all to authenticated using (public.is_member(household_id)) with check (public.is_member(household_id));
create policy categories_all on public.categories
  for all to authenticated using (public.is_member(household_id)) with check (public.is_member(household_id));
create policy income_sources_all on public.income_sources
  for all to authenticated using (public.is_member(household_id)) with check (public.is_member(household_id));
create policy budgets_all on public.budgets
  for all to authenticated using (public.is_member(household_id)) with check (public.is_member(household_id));
create policy transactions_all on public.transactions
  for all to authenticated using (public.is_member(household_id)) with check (public.is_member(household_id));

-- Table privileges for logged-in users only. The anon role gets nothing.
grant usage on schema public to authenticated;
grant select, update on public.households to authenticated;
grant select on public.household_members to authenticated;
grant select, insert, update, delete on public.people, public.categories, public.income_sources, public.transactions, public.budgets to authenticated;
grant execute on function public.is_member(uuid) to authenticated;

-- Realtime sync between phones.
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

-- The push edge function runs as service_role and needs table access.
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;

-- Note photos (private bucket, members only).
insert into storage.buckets (id, name, public)
values ('receipts', 'receipts', false)
on conflict (id) do nothing;

-- Files live under "<household_id>/<file>". Only household members can touch them.
create policy receipts_select on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and public.is_member(((storage.foldername(name))[1])::uuid));
create policy receipts_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts' and public.is_member(((storage.foldername(name))[1])::uuid));
create policy receipts_delete on storage.objects for delete to authenticated
  using (bucket_id = 'receipts' and public.is_member(((storage.foldername(name))[1])::uuid));
