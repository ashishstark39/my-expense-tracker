-- Push notifications setup. Run once in Supabase -> SQL Editor.
-- Copy to supabase/push-setup.local.sql (git-ignored) and replace the two placeholders first.

create extension if not exists pg_net;
create extension if not exists pg_cron;

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_household_idx on public.push_subscriptions(household_id);

alter table public.push_subscriptions enable row level security;
drop policy if exists push_subscriptions_own on public.push_subscriptions;
create policy push_subscriptions_own on public.push_subscriptions
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.is_member(household_id));
grant select, insert, update, delete on public.push_subscriptions to authenticated;

-- Private config: only database code can read it.
create schema if not exists private;
create table if not exists private.push_config (
  id int primary key default 1 check (id = 1),
  function_url text not null,
  secret text not null
);
insert into private.push_config (id, function_url, secret)
values (1, '__FUNCTION_URL__', '__PUSH_SECRET__')
on conflict (id) do update set function_url = excluded.function_url, secret = excluded.secret;

create or replace function private.notify_push(payload jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare cfg private.push_config;
begin
  select * into cfg from private.push_config where id = 1;
  if cfg.function_url is null then return; end if;
  perform net.http_post(
    url := cfg.function_url,
    body := payload,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', cfg.secret)
  );
exception when others then
  null; -- never block saving an entry because a notification failed
end;
$$;

create or replace function private.on_transaction_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.notify_push(jsonb_build_object('type', 'tx', 'id', new.id));
  return new;
end;
$$;

drop trigger if exists transactions_push on public.transactions;
create trigger transactions_push after insert on public.transactions
  for each row execute function private.on_transaction_insert();

create or replace function private.on_transaction_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.notify_push(jsonb_build_object('type', 'tx_deleted', 'actor', auth.uid(), 'tx', to_jsonb(old)));
  return old;
end;
$$;

drop trigger if exists transactions_push_delete on public.transactions;
create trigger transactions_push_delete after delete on public.transactions
  for each row execute function private.on_transaction_delete();

-- 9 pm IST evening reminder and 10 am IST salary / incentive check (cron runs in UTC).
select cron.schedule('push-evening', '30 15 * * *', $$select private.notify_push('{"type":"evening"}'::jsonb)$$);
select cron.schedule('push-noon', '30 6 * * *', $$select private.notify_push('{"type":"noon"}'::jsonb)$$);
select cron.schedule('push-afternoon', '30 9 * * *', $$select private.notify_push('{"type":"afternoon"}'::jsonb)$$);
select cron.schedule('push-morning', '30 4 * * *', $$select private.notify_push('{"type":"morning"}'::jsonb)$$);

-- The push edge function runs as service_role and needs table access.
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
