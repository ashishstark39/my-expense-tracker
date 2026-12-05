-- One-off: notify the other person when an entry is deleted. Run once in Supabase -> SQL Editor.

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
