-- One-off: let the push edge function read the tables. Run once in Supabase -> SQL Editor.
-- Needed because this project does not auto-grant API access to new tables.
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
