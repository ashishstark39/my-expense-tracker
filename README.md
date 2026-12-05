# My Expense Tracker

A private, shared expense tracker for two. React + TypeScript + Vite, Supabase for login and data, hosted free on GitHub Pages, installable on iPhone as a Home Screen app.

No personal data lives in this repo. All data is in Supabase, protected by Row Level Security, and only the two household logins can read it.

## Features

- Home: week, month and quarter views, donut by category, budgets, recent entries.
- Quick add with a numeric keypad. Note is required.
- Trends, rule-based Tips, search, category budgets.
- Live sync between both phones, and offline add (queued until you're back online).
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
9. `npm run dev` and open the printed address.

For an existing database, the one-off files in `supabase/` (`add-budgets.sql`, `update-categories.sql`, `reorder-categories.sql`) are already applied and should not be run again.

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

- `.env*` and `supabase/seed.local.sql` are git-ignored.
- The anon key is public by design. Every table has Row Level Security and the `anon` role has no table access.
- To verify, run `git log -p --all | grep -iE "your-email|your-key"` and expect no matches.
