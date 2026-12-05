-- Link each person to their login so the app opens on their own view.
-- Copy to supabase/link-people.local.sql (git-ignored), put the real emails in, and run it.
update public.people set user_id = (select id from auth.users where email = 'FIRST-EMAIL') where name = 'Ashish';
update public.people set user_id = (select id from auth.users where email = 'SECOND-EMAIL') where name = 'Aayushi';
