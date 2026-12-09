# My Expense Tracker

A private, shared expense tracker for two. React + TypeScript + Vite, Supabase for login and data, hosted free on GitHub Pages, installable on iPhone as a Home Screen app.

No personal data lives in this repo. All data is in Supabase, protected by Row Level Security, and only the two household logins can read it.

## Features

- Home: week, month and quarter views, donut by category, budgets, recent entries.
- Quick add with a numeric keypad. Note and who paid are required. Optional photo on the note.
- Views: opens on your own spending, with Combined, Ashish and Aayushi in the menu.
- Trends, rule-based Tips, search, category budgets.
- Live sync between both phones, and offline add (queued until you're back online).
- Push notifications: partner's new entries, budget alerts, evening and salary reminders.
- Settings: people, categories, income sources, savings target, CSV export and import.

## Setup from scratch

1. Install Node 18+ and run `npm install`.
2. Create a free Supabase project (region Mumbai).
3. Create `.env.local` (git-ignored):

   ```
   VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
   VITE_SUPABASE_ANON_KEY=YOUR-PUBLISHABLE-KEY
   ```

4. In Supabase, SQL Editor: run `supabase/schema.sql`.
5. Authentication, Users: add both users with "Auto confirm" on.
6. Copy `supabase/seed.example.sql` to `supabase/seed.local.sql` (git-ignored), put the two real emails in it, and run it in the SQL Editor.
7. Authentication, Sign In / Providers: turn off "Allow new users to sign up".
8. Authentication, URL Configuration: set Site URL to your live URL.
9. Run `supabase/grant-service-role.sql` so the push function can read the tables.
10. Copy `supabase/link-people.example.sql` to `supabase/link-people.local.sql`, fill in the emails and run it, so each login opens on its own view.
11. `npm run dev` and open the printed address.

For an existing database, the one-off files in `supabase/` (`add-budgets.sql`, `update-categories.sql`, `reorder-categories.sql`, `add-other-category.sql`, `add-bills-category.sql`, `add-delete-push.sql`, `add-views-photos.sql`, `add-reminders.sql`, `grant-service-role.sql`) are already applied and should not be run again.

## Push notifications

Web push needs a small server, which here is a Supabase Edge Function (`supabase/functions/send-push`) plus database triggers and two `pg_cron` jobs. All free.

1. Generate VAPID keys: `npx web-push generate-vapid-keys --json`.
2. Put the public key in `.env.local` as `VITE_VAPID_PUBLIC_KEY` and in the repo secrets (`gh secret set VITE_VAPID_PUBLIC_KEY`).
3. Create `supabase/push-secrets.local.env` (git-ignored) with `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (your site URL) and `PUSH_SECRET` (any long random string).
4. Copy `supabase/push-setup.example.sql` to `supabase/push-setup.local.sql`, replace `__FUNCTION_URL__` with `https://YOUR-PROJECT.supabase.co/functions/v1/send-push` and `__PUSH_SECRET__` with the same `PUSH_SECRET`, then run it in the SQL Editor. Choose "Run and enable RLS" if asked.
5. Log in and deploy the function:

   ```bash
   npx supabase login
   npx supabase secrets set --env-file supabase/push-secrets.local.env --project-ref YOUR-REF
   npx supabase functions deploy send-push --no-verify-jwt --use-api --project-ref YOUR-REF
   ```

6. On each phone, open the installed app: Settings, Notifications, Turn on notifications, then Send test in 10 s. Lock the phone straight away, because iPhone hides notifications while the app is open.

Notes:

- Alerts: partner's new entry or deleted entry, budget at 80% and 100%, reminders at 12 pm, 3 pm and 9 pm IST for everyone, a 10 am IST salary day reminder, and an incentive that is still uninvested after 7 days.
- `--no-verify-jwt` is intentional. The function rejects any call without the `PUSH_SECRET` header, except the in-app test, which needs a signed-in user.
- Redeploy the function after editing `supabase/functions/send-push/index.ts`.

## Deploy

Pushing to `main` builds and publishes to GitHub Pages through `.github/workflows/deploy.yml`. The workflow reads two repo secrets, `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`:

```bash
gh secret set VITE_SUPABASE_URL
gh secret set VITE_SUPABASE_ANON_KEY
```

The Vite `base` is `/my-expense-tracker/`. If you rename the repo, change it in `vite.config.ts` and `index.html`.

## Install on iPhone

1. Open the live URL in Safari.
2. Share, then Add to Home Screen, then Add.
3. Open the new icon and log in. Always use this icon, not a Safari tab.

To change the app icon, edit `assets/icon-source.svg` and run `npx pwa-assets-generator`, then move the generated files from `assets/` into `public/`.

## Back up your data

Settings, Data, Export CSV. Do this about once a month. Import restores from the same format.

## Free Supabase projects pause

A free Supabase project pauses after about 7 days without activity. Opening the app weekly is enough. If it pauses: open the Supabase dashboard, select the project and click Restore project. Your data is kept. Wait a couple of minutes, then reopen the app.

## Privacy checks

- `.env*` and `supabase/*.local.*` (seed, push secrets, push setup) are git-ignored.
- The anon key is public by design. Every table has Row Level Security and the `anon` role has no table access.
- To verify, run `git log -p --all | grep -iE "your-email|your-key"` and expect no matches.
