# Paisa — Money, made clear.

A calm, privacy-first personal budget tracker for students and young professionals.
Paisa is a fully responsive Indian-fintech dashboard built with **React 19, TypeScript, Vite 7, Recharts and Supabase**.

There is **no demo account and no seeded/fake data**. A fresh browser starts with a sign-in screen and an empty ledger; every number on the dashboard comes from transactions you add yourself.

| Dashboard | Owner-only usage admin (`/admin`) |
| --- | --- |
| ![Dashboard](docs/screenshots/dashboard-desktop.jpg) | ![Admin portal](docs/screenshots/admin-desktop.jpg) |

More screenshots (login and mobile dashboard) are in [`docs/screenshots`](docs/screenshots). The app also ships a full dark theme — use the moon/sun button on any page.

---

## What's inside

- **Bright / dark theme.** One tap on the moon/sun button (dashboard top bar, login page, admin page, callback/reset/404 pages) switches the whole app. Your choice is saved in this browser (`paisa.theme.v1`). Until you choose, Paisa follows your system's light/dark setting, and the theme is applied before first paint so there is no flash.
- **Real auth.** Email + password sign up / sign in. In Supabase mode every account must confirm its email before entering the dashboard, and password reset runs end to end (`/login` → Forgot password → email link → `/reset-password`). Without Supabase keys, accounts are stored safely in this browser so the app still works.
- **Auto-updating totals.** Total balance, total income and total expense (plus "this month" chips) recompute instantly when a transaction or the display currency changes.
- **Charts that make sense.** Spending-by-category donut with hover tooltips + legend, and a 6-month income-vs-expenses bar chart. Both follow the selected display currency and the active theme.
- **Add Transaction modal.** Title, amount, income/expense toggle, category (Food, Travel, Bills, Shopping, Salary, Other — filtered by type), date, currency, inline validation and double-submit protection.
- **Recent transactions ledger.** Search by title or category, a filter panel (All / Income / Expenses + category chips), active-filter badge, empty states, confirm-before-delete.
- **Multi-currency display.** INR by default plus USD, EUR, GBP, AED, SGD, AUD, CAD and JPY. Each transaction stores its own currency; totals convert using the static rates in `src/config/app.ts`. The preferred display currency is saved on the user's profile.
- **Money pulse.** Savings rate, top category and biggest expense for the current month.
- **Owner-only usage admin at `/admin`.** Visible only to the app creator you allow-list in Supabase (`app_admins`), or to the local account matching `VITE_ADMIN_EMAIL` in local mode. Shows who visited, visit count, time spent, last active and device — and **never** any financial data or passwords. Everyone else (signed out or signed in) sees a lock screen with an owner sign-in form, and the database itself refuses the data. Auto-refreshes every 30 seconds.
- **Two backends, one contract.** Every screen talks to the `BudgetBackend` interface; switching local → Supabase is a two-variable change (`.env.local`). See [Local mode vs Supabase mode](#local-mode-vs-supabase-mode).

---

## Quick start (no keys needed)

Prerequisites: **Node.js 20.19+** (or 22 LTS) and npm.

```bash
npm install
npm run dev
```

Open **http://localhost:5173**.

1. Click **Create an account**, enter your name, email and a password (8+ characters with a letter and a number).
2. In local mode you are signed in immediately and your dashboard starts empty: ₹0 balance, empty charts and a "No transactions yet" ledger. Add your first transaction with the **Add transaction** button.
3. Everything is saved in this browser's `localStorage`, so a reload keeps you signed in.
4. To try the owner admin locally, set `VITE_ADMIN_EMAIL` in `.env.local` to the email of a local account you create, restart the dev server, then open `/admin`.

> **Coming from the earlier demo build?** Your own local accounts and transactions are preserved. The old sample account (`demo@paisa.app`), its seeded transactions and the sample admin visitors are removed automatically the first time the updated app loads. Only that seeded demo content is deleted.

Other scripts:

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server on port 5173 |
| `npm run build` | Type-check and build the production bundle into `dist/` |
| `npm run preview` | Serve the production build on port 4173 |
| `npm run typecheck` | `tsc -b` only |

In local mode your account lives in `localStorage` (`paisa.mock.db.v1`, `paisa.mock.session.v1`, `paisa.visitor.v1`). Clearing site data or running `localStorage.clear(); location.reload();` **deletes your local account and its transactions** — there is no server copy. Treat local mode as a single-device/offline mode, not a backup.

---

## Local mode vs Supabase mode

| | Local mode | Supabase mode |
| --- | --- | --- |
| Selected when | `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` are absent | Both env vars are present |
| Accounts | Created and kept in this browser | Real Supabase Auth users |
| Email verification | Not needed locally; account is active immediately | Real verification link required before login |
| Password reset | No mail server; page explains this | Sends a real recovery link |
| Data storage | `localStorage` in this browser | Postgres with Row Level Security |
| `/admin` access | Local account whose email equals `VITE_ADMIN_EMAIL` (nobody if unset) | Caller listed in `app_admins` (SQL-managed allow-list) |
| `/admin` data | Visits recorded by this browser only | Live heartbeats from every visitor via `get_admin_usage_overview()` |

Local mode is the no-setup fallback so the app runs anywhere without accounts or keys. It contains **no demo login, no prefilled transactions and no sample visitors**.

**How the swap works** — nothing in the UI imports an adapter directly:

```
src/lib/data/index.ts               chooses local vs supabase from env
src/lib/data/mockBackend.ts         local browser-storage adapter (file name kept for history)
src/lib/data/supabaseBackend.ts     BudgetBackend on Supabase Auth + Postgres
src/lib/data/errors.ts              shared AppError + friendly error mapping
src/types/index.ts                  the BudgetBackend contract
supabase/migrations/20270101000000_init.sql   tables, RLS, triggers, RPCs
```

Vite inlines `VITE_*` variables at build time, so restart `npm run dev` after editing `.env.local`, and redeploy on Vercel after changing environment variables.

---

## Connect Supabase (about 10 minutes)

**Yes — you need the SQL for the real cloud app.** It creates the tables, security policies and owner-only admin functions. Run it once per Supabase project; it is safely re-runnable. The file is [`supabase/migrations/20270101000000_init.sql`](supabase/migrations/20270101000000_init.sql). Local mode works without it, but it cannot sync accounts or data across devices.

### 1. Create the project

1. Go to <https://supabase.com/dashboard> → **New project**. Pick a region near your users and save the database password.
2. **Project Settings → API**: copy the **Project URL** and the **`anon` (publishable) key**. Never put a `service_role` key in frontend env vars.

### 2. Run the SQL migration

1. In Supabase open **SQL Editor → New query**, paste the entire contents of [`supabase/migrations/20270101000000_init.sql`](supabase/migrations/20270101000000_init.sql), and click **Run**.
   CLI alternative: `npx supabase link --project-ref <your-ref>` then `npx supabase db push`.
2. **Already ran the older SQL before?** Run the current file again. It is idempotent and replaces the old public admin function with the owner-only version, adds `app_admins` + `is_current_user_admin()`, and sets the new grants.
3. The script creates:
   - tables `profiles`, `transactions`, `app_admins`, `usage_sessions`;
   - RLS policies (owner-only for `profiles` and `transactions`; RLS on with **zero policies and zero grants** for `app_admins` and `usage_sessions`);
   - triggers (`on_auth_user_created` creates a profile automatically, `profiles_set_updated_at`);
   - RPCs `record_usage_heartbeat(...)`, `is_current_user_admin()`, `get_admin_usage_overview()`;
   - and ends with `notify pgrst, 'reload schema';`.
4. Sanity check: **Table Editor** shows the four tables in `public`, each with RLS enabled.

### 3. Auth settings

In **Authentication**:

- **Sign In / Providers → Email**: enabled. Turn **Confirm email ON** — this is what enforces verified-email-only sign in.
- **URL Configuration**:
  - **Site URL**: your production URL (e.g. `https://paisa.vercel.app`), or `http://localhost:5173` while developing.
  - **Redirect URLs** — add every URL you'll use:
    ```
    http://localhost:5173/auth/callback
    http://localhost:5173/reset-password
    https://<your-vercel-domain>/auth/callback
    https://<your-vercel-domain>/reset-password
    ```
    Vercel **preview** deployments get a new hostname per deploy; add `https://<project>-*.vercel.app/**` (or individual preview URLs) if you want verification links to work there.
- The default **Confirm signup** and **Reset password** email templates work as-is. The app passes `emailRedirectTo: <origin>/auth/callback` and `redirectTo: <origin>/reset-password`.
- **Email delivery**: Supabase's built-in SMTP only sends a handful of emails per hour and is meant for testing. For real users, configure custom SMTP under **Project Settings → Authentication → SMTP** and ask them to check spam.

### 4. Create your owner account and allow-list it

The creator-only admin is controlled by the `app_admins` table. Nobody can read or write that table from the app; it is managed only from the Supabase SQL Editor (or a `service_role` server).

1. Deploy the app with the Supabase env vars (next step), or use local dev with `.env.local` — either way, **sign up once with the email that should own `/admin`** and click the verification link.
2. Make sure the account exists under **Authentication → Users**.
3. In **SQL Editor**, run (replace the email with yours):

   ```sql
   insert into public.app_admins (user_id)
   select id from auth.users where email = 'you@example.com'
   on conflict (user_id) do nothing;
   ```

   Only one email can match. If you get 0 rows, the account hasn't been created yet or the email differs.
4. Sign in as that account and open **`/admin`** (or click the shield icon / "Usage admin" link that now appears for owners). Everyone else — including other signed-in members — sees the lock screen, and the database RPC returns `Admin access required` (`42501`) to them.

To add or remove owners later:

```sql
-- check who is an owner
select a.user_id, u.email, a.created_at
from public.app_admins a join auth.users u on u.id = a.user_id;

-- add another owner
insert into public.app_admins (user_id)
select id from auth.users where email = 'co-owner@example.com'
on conflict (user_id) do nothing;

-- remove an owner
delete from public.app_admins
where user_id = (select id from auth.users where email = 'old-owner@example.com');
```

### 5. Environment variables

**Local `.env.local`** (copy `.env.example`, already git-ignored):

```env
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon-or-publishable-key>

# Optional — Local mode only. Ignored when Supabase is configured.
VITE_ADMIN_EMAIL=
```

**Vercel** — Project → Settings → Environment Variables (Production + Preview + Development):

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_ADMIN_EMAIL` is **not needed** in Supabase mode (the owner allow-list lives in `app_admins`). Leave it out so there is a single source of truth.

Restart `npm run dev` (or redeploy on Vercel — Vite bakes env vars in at build time). The pill on the login page changes to **"Secure · powered by Supabase"** and the dashboard badge becomes **"Live · synced to Supabase"**.

What changes in Supabase mode:

- Sign up sends a real verification email; unverified users cannot enter the dashboard.
- Signing in before verifying shows the error plus a **Resend verification email** action.
- **Forgot password** sends a real recovery link that lands on `/reset-password`, lets the user set a new password, then signs them out to sign in again.
- Transactions and profile live in Postgres, one row per user, guarded by RLS.
- `/admin` reads real heartbeats through `get_admin_usage_overview()`; the "On this device" banner disappears. Signed-in visitors show their display name and email, guests show as `Guest · ABC123`.

**Your existing local account is not deleted when you add Supabase keys** — it stays in this browser's `localStorage` and reappears if you remove the env vars again. Supabase mode uses its own cloud accounts, so to use the same email in the cloud, create the account once in Supabase and re-enter your transactions there. Passwords cannot be exported from the local browser store by design.

---

## Push to GitHub

> This folder is already a git repository on branch `main` with `origin` pointing at the project's GitHub repo. If you start from a copy without git history:

```bash
git init
git add .
git commit -m "Build Paisa budget tracker"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

`.gitignore` already excludes `node_modules`, `dist`, `.env*` (except `.env.example`), `.vercel`, `*.tsbuildinfo` and logs. Only `VITE_` variables belong in the frontend; the anon key is designed to be public (RLS protects the data), but never commit a `service_role` key or SMTP credentials.

---

## Deploy on Vercel

**Option A — Dashboard**

1. Go to <https://vercel.com/new> and import the GitHub repository.
2. Framework preset **Vite** is detected (also pinned in [`vercel.json`](vercel.json)). Build command `npm run build`, output directory `dist`.
3. Under **Environment Variables** (Production + Preview + Development) add:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. Click **Deploy**. Then open your Supabase **URL Configuration** and add the production domain's `/auth/callback` and `/reset-password` to the Redirect URLs (and set **Site URL** to the domain).
5. Changing env vars later requires a redeploy (Vite bakes them in at build time).

**Option B — Vercel CLI**

```bash
npm i -g vercel
vercel login
vercel          # preview deployment
vercel --prod   # production deployment
```

[`vercel.json`](vercel.json) sets the framework, build command, output folder and an SPA rewrite, so deep links such as `/admin`, `/auth/callback`, `/reset-password` and `/dashboard` work on refresh. If refreshes return 404 on another host, add an equivalent "rewrite all to `/index.html`" rule.

No Vercel? `npm run build` produces a static `dist/` that can be hosted on Netlify, Cloudflare Pages, GitHub Pages, etc. — just configure the SPA fallback and the same two environment variables. Remember to add that domain to Supabase's Redirect URLs too.

---

## The owner-only `/admin` portal

`/admin` is **not public**. It is visible only to the app creator (the account listed in `app_admins` in Supabase mode, or the local account whose email equals `VITE_ADMIN_EMAIL` in local mode).

- **Signed out** → a lock card with an **Owner sign in** form (owner email + password, plus a Forgot password link). Signing in with the owner account unlocks the portal right there; no redirect to `/login` is needed.
- **Signed in as a regular member** → the same lock card names the current account and offers "Back to dashboard" or "Sign out", followed by the same owner sign-in form. Trying a non-owner account in that form is rejected and immediately signed out, and no usage data is ever requested.
- **Owner** → the full usage overview. The portal links (top-bar shield on the dashboard, footer "Usage admin", and admin pages) only render for owners.
- **Self-explanatory lock screen** → the card shows whether the build is connected to Supabase or running in Local mode. In Supabase mode, if a signed-in account isn't in `app_admins`, it shows the exact `insert into public.app_admins …` SQL for that email with a **Copy SQL** button. If the owner-check RPC itself fails (migration not applied), it shows the error and tells you to run the SQL file.

**What it shows (owner only)**

- Per visitor: display name (signed-in members), email address, or `Guest · ABC123` for anonymous guests, Member/Guest badge, visit count, total time spent (~average per visit), last active (relative + first seen date), and a device summary such as "Chrome on Windows" or "Safari on iOS".
- Summary cards: total visitors, active today, signed-in members, guests browsing, average time per visitor, total time tracked, sessions recorded, active now.
- Search and a Members / Guests / All filter; manual refresh plus an auto-refresh every 30 seconds.

In **local mode** the banner says "On this device" and the table only contains visits recorded by this browser — no sample visitors. In **Supabase mode** it contains live data from all visitors.

**How the privacy and access boundaries are enforced**

1. **Separate tables.** `usage_sessions` stores only visit metadata: a random visitor id, optional user id, timestamps, accumulated visible seconds, entry path and user-agent string. There is no column for amounts, titles, categories, notes or passwords.
2. **Locked tables.** Both `usage_sessions` and `app_admins` have RLS enabled with *no policies*, and all privileges are revoked from `anon` and `authenticated`. Clients cannot query or modify them directly.
3. **Server-side owner check.** `get_admin_usage_overview()` is `security definer`, executable only by `authenticated`, and raises `42501 Admin access required` unless `auth.uid()` is in `app_admins`. The frontend only decides whether to show the page; the database enforces it. `is_current_user_admin()` returns just a boolean for the caller so the UI knows whether to show owner links.
4. **No finance data, ever.** Neither RPC reads `public.transactions`. The admin response contains only the visitor metadata listed above.

**What the browser sends**

A random visitor id (reused from `localStorage`), a fresh session UUID per page load, the current route path, visible seconds, the user-agent string, and the signed-in user's id when signed in. Time is only counted while the tab is visible; a visit is "active now" when a heartbeat arrived in the last 2 minutes. No IP addresses, fingerprints, keystrokes or page contents are collected by the app.

**Caveats to be aware of**

- The owner sees registered members' email addresses and device labels — that is the requested behaviour. Keep the owner account secure and only add people you trust to `app_admins`.
- Clearing site data resets the visitor id, so one person can appear as multiple guests.
- User-agent strings are stored (truncated to 300 characters) to derive the device label.
- `usage_sessions` grows over time. For production, schedule a cleanup (for example with `pg_cron`):
  ```sql
  delete from public.usage_sessions
  where last_seen_at < now() - interval '180 days';
  ```

**Pausing or removing the admin portal**

```sql
-- Pause /admin for everyone (heartbeats keep recording; the page shows its error state)
revoke execute on function public.get_admin_usage_overview() from authenticated;
notify pgrst, 'reload schema';

-- Re-enable later
grant execute on function public.get_admin_usage_overview() to authenticated;
notify pgrst, 'reload schema';

-- Transfer ownership: add the new owner, remove the old one (see step 4 above)
```

---

## Customize

| What | Where |
| --- | --- |
| Brand name, tagline, default currency | `src/config/app.ts` (`APP_CONFIG`) |
| Page title, meta description, favicon, theme-color, first-paint theme script | `index.html`, `public/favicon.svg` |
| Light / dark palette, category badge tints, shared UI tokens | `src/styles/tokens.css` (`:root` and `[data-theme='dark']`) |
| Currencies and exchange rates | `CURRENCIES` in `src/config/app.ts` — `inrPerUnit` is how many INR one unit is worth. Static and offline-friendly; swap for a live FX feed inside `convertCurrency()` in `src/lib/format.ts`. Add new codes to `CurrencyCode` in `src/types/index.ts` and to the SQL `currency` checks. |
| Categories and chart colors | `CATEGORIES` in `src/config/app.ts`; badge tint + ink per category live in `tokens.css` as `--cat-<id>-tint` / `--cat-<id>-ink` (light and dark values). In Supabase mode also widen the `transactions` category checks (`category in (...)`) and `transactions_category_matches_type` in the database. |
| Theme toggle button | `src/components/ThemeToggle.tsx`, context in `src/context/ThemeContext.tsx` (storage key `paisa.theme.v1`). Keep the key and colours in sync with the bootstrap script in `index.html`. |
| Local-mode owner email | `VITE_ADMIN_EMAIL` in `.env.local` (never used when Supabase is configured) |

Example: widening categories in Supabase after editing `CATEGORIES`:

```sql
alter table public.transactions drop constraint if exists transactions_category_check;
alter table public.transactions
  add constraint transactions_category_check
  check (category in ('food', 'travel', 'bills', 'shopping', 'salary', 'other', 'health'));

alter table public.transactions drop constraint if exists transactions_category_matches_type;
alter table public.transactions
  add constraint transactions_category_matches_type
  check (
    (type = 'income' and category in ('salary', 'other'))
    or (type = 'expense' and category in ('food', 'travel', 'bills', 'shopping', 'other', 'health'))
  );
```

---

## Project structure

```
budget-tracker/
├─ index.html                     Google Fonts, meta, early theme script, app mount
├─ vercel.json                    Vite framework + SPA rewrite
├─ .env.example                   VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY / VITE_ADMIN_EMAIL
├─ public/favicon.svg
├─ docs/screenshots/              README screenshots
├─ supabase/migrations/
│  └─ 20270101000000_init.sql     tables, RLS, triggers, RPCs (re-runnable)
└─ src/
   ├─ App.tsx                     routes, guards, theme provider, ActivityTracker
   ├─ main.tsx
   ├─ config/app.ts               brand, currencies/FX, categories, local owner email
   ├─ types/index.ts              domain types + BudgetBackend contract
   ├─ lib/
   │  ├─ analytics.ts             totals, monthly series, category breakdown
   │  ├─ format.ts                INR formatting, convertCurrency, dates, errors
   │  ├─ device.ts                user-agent → "Chrome on Windows"
   │  ├─ visitor.ts               visitor id + per-load session id
   │  └─ data/                    index (selector), mockBackend (local storage),
   │                              supabaseBackend, errors
   ├─ context/                    AuthContext, ThemeContext, ToastContext
   ├─ hooks/                      useFinance, useActivityHeartbeat
   ├─ components/
   │  ├─ layout/TopNav.tsx        brand, currency selector, theme toggle, admin, add, avatar, logout
   │  ├─ dashboard/               BalanceCards, SpendingDonut, CashflowBars,
   │  │                           AddTransactionModal, TransactionList,
   │  │                           InsightCard, DashboardSkeleton
   │  ├─ ui/Modal.tsx             focus trap, Escape, scroll lock
   │  ├─ ThemeToggle.tsx, Brand.tsx, CategoryGlyph.tsx
   ├─ pages/                      LoginPage, AuthCallbackPage, ResetPasswordPage,
   │                              DashboardPage, AdminPage, NotFoundPage
   └─ styles/                     tokens.css, auth.css, dashboard.css, admin.css
```

Routes: `/` → redirects by auth state · `/login` (and `?mode=signup` / `?mode=forgot`, optional `?next=/admin`) · `/auth/callback` · `/reset-password` · `/dashboard` (protected) · `/admin` (owner-only, locks itself for everyone else) · `*` → 404.

---

## Backend reference — tables, RPCs and APIs

### Supabase Postgres (accessed through PostgREST with the public anon key)

| Table | Purpose | Access |
| --- | --- | --- |
| `profiles` | `id` (FK `auth.users`), `full_name`, `preferred_currency`, timestamps | RLS + grants: `authenticated` may select / insert / update only their own row (`auth.uid() = id`). `anon` has no access. |
| `transactions` | `id`, `user_id`, `title` (1–80 chars), `amount numeric(14,2)` > 0, `type`, `category`, `currency`, `occurred_on`, `created_at` | RLS + grants: `authenticated` may select / insert / update / delete only their own rows. Index on `(user_id, occurred_on desc, created_at desc)`. `anon` has no access. |
| `app_admins` | `user_id` (FK `auth.users`, PK), `created_at` — the owner allow-list | RLS on, **no policies**, no grants to `anon` / `authenticated`. SQL Editor / `service_role` only. |
| `usage_sessions` | `id` (client session UUID), `visitor_id`, `user_id` (nullable), `started_at`, `last_seen_at`, `duration_seconds`, `entry_path`, `user_agent` | RLS on, **no policies**, no grants to `anon` / `authenticated`; reachable only through the RPCs below. |

| RPC | Who can execute | Returns |
| --- | --- | --- |
| `record_usage_heartbeat(p_session_id, p_visitor_id, p_seconds, p_path, p_user_agent)` | `anon`, `authenticated` | `void`. Upserts visit metadata; clamps seconds to 0–120 per call, ignores malformed ids, only updates a session created by the same `visitor_id`, truncates path to 120 / user-agent to 300 chars. Accepts no financial fields. |
| `is_current_user_admin()` | `authenticated` only | `boolean` — whether the caller (`auth.uid()`) is listed in `app_admins`. |
| `get_admin_usage_overview()` | `authenticated` only, and **only succeeds for `app_admins`** (otherwise raises `42501 Admin access required`) | JSON `{ generated_at, totals, visitors[] }` with visitor id, display name, member email, membership, visit count, total seconds, first/last seen, user-agent. Never reads `transactions`. |
| `set_updated_at()` / `handle_new_user()` | nobody (`revoke`d from API roles) | Trigger functions: keep `profiles.updated_at` fresh and create a profile row on new `auth.users` rows. |

### Supabase Auth (via `supabase-js`)

| Method | Used for |
| --- | --- |
| `signUp` | Create account with `full_name` + `preferred_currency` metadata; redirect to `<origin>/auth/callback` |
| `signInWithPassword` | Sign in (client blocks unverified users) |
| `signOut` | Log out / clear sessions |
| `resend` | Resend signup verification email |
| `resetPasswordForEmail` | Send password-recovery link to `<origin>/reset-password` |
| `exchangeCodeForSession` | Complete PKCE-style `?code=` redirects on `/auth/callback` and `/reset-password` |
| `setSession` | Complete implicit `#access_token=…` redirects |
| `updateUser` | Save the new password on `/reset-password` |
| `getSession` | Restore a session on load (then hydrate `isAdmin`) |
| `onAuthStateChange` | Keep the React auth context in sync |

No Edge Functions, custom servers, storage buckets or Realtime channels are used. The frontend talks **directly** to Supabase Auth and PostgREST, protected by RLS and the RPC checks above.

---

## Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Login page says "Local · saved in this browser" | `VITE_SUPABASE_*` env vars are not set | Create `.env.local` from `.env.example`, add both keys, restart the dev server (and redeploy on Vercel) |
| "The database isn't ready yet…" or `/admin` shows the error state after connecting Supabase | SQL migration hasn't been run, or PostgREST hasn't reloaded | Run `supabase/migrations/20270101000000_init.sql` in the SQL Editor (it ends with `notify pgrst, 'reload schema'`) |
| `/admin` shows the lock screen for your own account | The signed-in account is not in `app_admins` (or the old SQL is still installed) | Read the note at the bottom of the lock card: in Supabase mode it shows the exact `insert into public.app_admins …` SQL (with a Copy SQL button) when your account isn't allow-listed, or the RPC error when the migration hasn't been applied. Re-run the SQL file if needed, then run the shown insert |
| `/admin` card says "Local mode · not connected to Supabase" | The deployed build has no `VITE_SUPABASE_*` env vars, so it uses browser storage and cannot know about other visitors or use your Supabase account | Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Vercel, redeploy, then sign in with your Supabase owner account |
| No verification email arrives | Default SMTP rate limit, or it landed in spam | Wait ~60s, use **Resend verification email**, check spam, configure custom SMTP for production |
| Verification link redirects to the wrong place | The current origin isn't in Supabase's Redirect URLs | Add `<origin>/auth/callback` and `<origin>/reset-password` to Auth → URL Configuration |
| Sign in says "Email not confirmed" | Account exists but the link wasn't clicked | Click the email link, or use **Resend verification email** on the login error |
| `/reset-password` says the link is invalid | Link expired or was already used | Request a new one from **Forgot password?**; make sure `/reset-password` is allow-listed |
| Refreshing `/admin` or `/dashboard` gives a 404 on hosting | SPA rewrite missing | Keep `vercel.json` in the repo root (or add an equivalent fallback to `index.html`) |
| Local account not visible on another device/browser | Local mode stores accounts per browser | Connect Supabase (SQL + env vars) and create the account there |
| Local account/transactions disappeared after clearing site data | `localStorage` was cleared | Local data has no server copy; restore from a backup or recreate transactions. Use Supabase for durable storage |
| Changed `.env.local` / Vercel env vars has no effect | Vite inlines `VITE_*` at build time | Restart the dev server, or redeploy on Vercel |
| `npm install` warns about esbuild install scripts | npm blocked postinstall scripts | `npm rebuild esbuild` (or reinstall with install scripts allowed) |

---

## Security notes & limitations

- **`/admin` is owner-only, enforced in the database** — only `app_admins` members get data from `get_admin_usage_overview()`, and `app_admins` itself has no API access. The page still locks itself for non-owners so nothing is fetched or shown to them.
- **The owner can see member names and emails** in the usage list (along with visit metadata). Guests remain anonymous (`Guest · <id suffix>`). Transactions, amounts, categories, notes and passwords are never returned by any admin RPC.
- **Local mode is single-device mode**, not a sync or backup service: data and password hashes live in the browser's `localStorage`. Use Supabase for real multi-device accounts. Local-mode `/admin` trusts the browser to compare the signed-in email with `VITE_ADMIN_EMAIL`; that is fine for a device-local demo and irrelevant in Supabase mode.
- **Static FX rates** in `src/config/app.ts` are indicative values for offline use, not live market rates.
- **Validation is mirrored in the database**: title length, positive amounts with a sane upper bound, currency allow-list, and category/type consistency are all Postgres check constraints as well as form rules.
- **The Supabase anon key is safe to ship** — RLS and the RPC checks are the gate. Never expose the `service_role` key or SMTP credentials in `VITE_*` variables.
- **Heartbeat abuse**: `record_usage_heartbeat` clamps each call to 120 seconds and validates the visitor id, but there is no per-visitor rate limit; for a high-traffic production deployment consider adding one or routing heartbeats through an Edge Function.
- **Built with** React 19, React Router 7, Recharts 3, lucide-react, Supabase JS and a hand-rolled CSS design system (no UI kit) with light/dark tokens.
