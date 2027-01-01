# Paisa — Money, made clear.

A calm, privacy-first personal budget tracker for students and young professionals.
Paisa is a fully responsive Indian-fintech dashboard built with **React 19, TypeScript, Vite 7, Recharts and Supabase**.

There is **no demo account and no seeded/fake data**. A fresh browser starts with a sign-in screen and an empty ledger; every number on the dashboard comes from transactions you add yourself.

| Dashboard | Usage admin (`/admin`, no login) |
| --- | --- |
| ![Dashboard](docs/screenshots/dashboard-desktop.jpg) | ![Admin portal](docs/screenshots/admin-desktop.jpg) |

More screenshots (login, mobile dashboard, mobile admin) are in [`docs/screenshots`](docs/screenshots).

---

## What's inside

- **Real auth.** Email + password sign up / sign in. In Supabase mode every account must confirm its email before entering the dashboard, and password reset runs end to end (`/login` → Forgot password → email link → `/reset-password`). Without Supabase keys, accounts are stored safely in this browser so the app still works.
- **Auto-updating totals.** Total balance, total income and total expense (plus "this month" chips) recompute instantly when a transaction or the display currency changes.
- **Charts that make sense.** Spending-by-category donut with hover tooltips + legend, and a 6-month income-vs-expenses bar chart. Both follow the selected display currency.
- **Add Transaction modal.** Title, amount, income/expense toggle, category (Food, Travel, Bills, Shopping, Salary, Other — filtered by type), date, currency, inline validation and double-submit protection.
- **Recent transactions ledger.** Search by title or category, a filter panel (All / Income / Expenses + category chips), active-filter badge, empty states, confirm-before-delete.
- **Multi-currency display.** INR by default plus USD, EUR, GBP, AED, SGD, AUD, CAD and JPY. Each transaction stores its own currency; totals convert using the static rates in `src/config/app.ts`. The preferred display currency is saved on the user's profile.
- **Money pulse.** Savings rate, top category and biggest expense for the current month.
- **Public usage admin at `/admin`.** No login by request. Shows who visited, visit count, time spent, last active and device — with masked emails (`a***@domain`) and **never** any financial data. Auto-refreshes every 30 seconds.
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

**Yes — you need the SQL for the real cloud app.** It creates the tables, security policies and admin functions. Run it once per Supabase project; it is safely re-runnable. The file is [`supabase/migrations/20270101000000_init.sql`](supabase/migrations/20270101000000_init.sql). Local mode works without it, but it cannot sync accounts or data across devices.

### 1. Create the project

1. Go to <https://supabase.com/dashboard> → **New project**. Pick a region near your users and save the database password.
2. **Project Settings → API**: copy the **Project URL** and the **`anon` (publishable) key**. Never put a `service_role` key in frontend env vars.

### 2. Run the SQL migration

1. In Supabase open **SQL Editor → New query**, paste the entire contents of [`supabase/migrations/20270101000000_init.sql`](supabase/migrations/20270101000000_init.sql), and click **Run**.
   CLI alternative: `npx supabase link --project-ref <your-ref>` then `npx supabase db push`.
2. The script is safely re-runnable. It creates:
   - tables `profiles`, `transactions`, `usage_sessions`;
   - RLS policies (owner-only for profiles and transactions, zero direct client access to `usage_sessions`);
   - triggers (`on_auth_user_created` creates a profile automatically, `profiles_set_updated_at`);
   - RPCs `record_usage_heartbeat(...)` and `get_admin_usage_overview()`;
   - and ends with `notify pgrst, 'reload schema';`.
3. Sanity check: **Table Editor** shows the three tables in `public`, each with RLS enabled.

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

### 4. Local environment

Copy `.env.example` to `.env.local` (already git-ignored):

```env
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon-or-publishable-key>
```

Restart `npm run dev`. The pill on the login page changes to **"Secure · powered by Supabase"** and the dashboard badge becomes **"Live · synced to Supabase"**.

What changes in Supabase mode:

- Sign up sends a real verification email; unverified users cannot enter the dashboard.
- Signing in before verifying shows the error plus a **Resend verification email** action.
- **Forgot password** sends a real recovery link that lands on `/reset-password`, lets the user set a new password, then signs them out to sign in again.
- Transactions and profile live in Postgres, one row per user, guarded by RLS.
- `/admin` reads real heartbeats through `get_admin_usage_overview()`; the "On this device" banner disappears. Signed-in visitors show their display name and masked email; guests show as `Guest · ABC123`.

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

## The public `/admin` portal (no login)

`/admin` is intentionally open — no account required. It is also linked from the login page and the dashboard footer.

**What it shows**

- Per visitor: display name (registered users only) or `Guest · ABC123`, masked email, Member/Guest badge, visit count, total time spent (~average per visit), last active (relative + first seen date), and a device summary such as "Chrome on Windows" or "Safari on iOS".
- Summary cards: total visitors, active today, signed-in members, guests browsing, average time per visitor, total time tracked, sessions recorded, active now.
- Search and a Members / Guests / All filter; manual refresh plus an auto-refresh every 30 seconds.

In **local mode** the banner says "On this device" and the table only contains visits recorded by this browser — no sample visitors. In **Supabase mode** it contains live data from all visitors.

**How the privacy boundary is enforced (three layers)**

1. **Separate table.** `usage_sessions` stores only visit metadata: a random visitor id, optional user id, timestamps, accumulated visible seconds, entry path and user-agent string. There is no column for amounts, titles, categories, notes or passwords.
2. **Locked table.** RLS is enabled with *no policies*, and all privileges are revoked from `anon` and `authenticated`. Only two `security definer` RPCs touch it:
   - `record_usage_heartbeat(...)` — write path. Clamps each heartbeat to 0–120 seconds, ignores malformed ids, only updates a session created by the same visitor id, truncates path to 120 and user-agent to 300 characters, and accepts no financial fields at all.
   - `get_admin_usage_overview()` — read path. Returns only usage metadata with emails already masked.
3. **Masked inside the database.** `get_admin_usage_overview()` joins `auth.users` solely to build `first character + ***@ + domain`. Raw email addresses never leave Postgres, and the function never reads `transactions`.

**What the browser sends**

A random visitor id (reused from `localStorage`), a fresh session UUID per page load, the current route path, visible seconds, the user-agent string, and the opaque signed-in user id/name when signed in. Time is only counted while the tab is visible; a visit is "active now" when a heartbeat arrived in the last 2 minutes. No IP addresses, fingerprints, keystrokes or page contents are collected by the app.

**Caveats to be aware of**

- Anyone with the URL can see usage metadata, including the display names of registered users and masked emails. That is the requested behaviour; if you would rather require a login, see the next section.
- Clearing site data resets the visitor id, so one person can appear as multiple guests.
- User-agent strings are stored (truncated to 300 characters) to derive the device label.
- `usage_sessions` grows over time. For production, schedule a cleanup (for example with `pg_cron`):
  ```sql
  delete from public.usage_sessions
  where last_seen_at < now() - interval '180 days';
  ```

### Locking down `/admin` (optional)

**Quick off-switch** — keep collecting heartbeats, but stop exposing the portal:

```sql
revoke execute on function public.get_admin_usage_overview() from anon, authenticated;
notify pgrst, 'reload schema';
```

The `/admin` page will then show its "Usage analytics aren't available right now" state for everyone; only server-side callers using the `service_role` key can read the data still. Heartbeat ingestion keeps working because it is a separate function.

**Login-protected admin** — a sketch if you want to keep the page but restrict it:

1. Add a flag and mark yourself as admin in the SQL Editor:
   ```sql
   alter table public.profiles add column if not exists is_admin boolean not null default false;
   update public.profiles set is_admin = true where id = '<your-auth-user-uuid>';
   ```
2. Recreate `get_admin_usage_overview()` keeping the existing query, but add at the top of a `plpgsql` body:
   ```sql
   if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
     raise exception 'Admin access required' using errcode = '42501';
   end if;
   ```
   Then `revoke execute ... from anon;` and `grant execute ... to authenticated;`.
3. Wrap the `/admin` route in `<ProtectedRoute />` in `src/App.tsx` so only signed-in users can open the page.

---

## Customize

| What | Where |
| --- | --- |
| Brand name, tagline, default currency | `src/config/app.ts` (`APP_CONFIG`) |
| Page title, meta description, favicon | `index.html`, `public/favicon.svg` |
| Currencies and exchange rates | `CURRENCIES` in `src/config/app.ts` — `inrPerUnit` is how many INR one unit is worth. Static and offline-friendly; swap for a live FX feed inside `convertCurrency()` in `src/lib/format.ts`. Add new codes to `CurrencyCode` in `src/types/index.ts` and to the SQL `currency` checks. |
| Categories and colors | `CATEGORIES` in `src/config/app.ts`. In Supabase mode also widen the `transactions` category checks (`category in (...)`) and `transactions_category_matches_type` in the database. |
| Design tokens (colors, spacing, radii, shadows) | `src/styles/tokens.css`; page styles in `auth.css`, `dashboard.css`, `admin.css` |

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
├─ index.html                     Google Fonts, meta, app mount
├─ vercel.json                    Vite framework + SPA rewrite
├─ .env.example                   VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY
├─ public/favicon.svg
├─ docs/screenshots/              README screenshots
├─ supabase/migrations/
│  └─ 20270101000000_init.sql     tables, RLS, triggers, RPCs
└─ src/
   ├─ App.tsx                     routes, guards, ActivityTracker
   ├─ main.tsx
   ├─ config/app.ts               brand, currencies/FX, categories
   ├─ types/index.ts              domain types + BudgetBackend contract
   ├─ lib/
   │  ├─ analytics.ts             totals, monthly series, category breakdown
   │  ├─ format.ts                INR formatting, convertCurrency, dates, errors
   │  ├─ device.ts                user-agent → "Chrome on Windows"
   │  ├─ visitor.ts               visitor id + per-load session id
   │  └─ data/                    index (selector), mockBackend (local storage),
   │                              supabaseBackend, errors
   ├─ context/                    AuthContext, ToastContext
   ├─ hooks/                      useFinance, useActivityHeartbeat
   ├─ components/
   │  ├─ layout/TopNav.tsx        brand, currency selector, add, avatar, logout
   │  ├─ dashboard/               BalanceCards, SpendingDonut, CashflowBars,
   │  │                           AddTransactionModal, TransactionList,
   │  │                           InsightCard, DashboardSkeleton
   │  ├─ ui/Modal.tsx             focus trap, Escape, scroll lock
   │  ├─ Brand.tsx, CategoryGlyph.tsx
   ├─ pages/                      LoginPage, AuthCallbackPage, ResetPasswordPage,
   │                              DashboardPage, AdminPage, NotFoundPage
   └─ styles/                     tokens.css, auth.css, dashboard.css, admin.css
```

Routes: `/` → redirects by auth state · `/login` (and `?mode=signup` / `?mode=forgot`) · `/auth/callback` · `/reset-password` · `/dashboard` (protected) · `/admin` (public) · `*` → 404.

---

## Data model (Supabase)

| Table | Purpose | Access |
| --- | --- | --- |
| `profiles` | `id` (FK `auth.users`), `full_name`, `preferred_currency`, timestamps | Owner-only select / insert / update via RLS (`auth.uid() = id`) |
| `transactions` | `id`, `user_id`, `title` (1–80 chars), `amount numeric(14,2)` > 0, `type`, `category`, `currency`, `occurred_on`, `created_at` | Owner-only select / insert / update / delete via RLS; index on `(user_id, occurred_on desc, created_at desc)` |
| `usage_sessions` | `id` (client session UUID), `visitor_id`, `user_id` (nullable), `started_at`, `last_seen_at`, `duration_seconds`, `entry_path`, `user_agent` | RLS on, **no policies**, no privileges for `anon`/`authenticated`; reachable only through the two RPCs below |

| RPC | Who can call it | Returns |
| --- | --- | --- |
| `record_usage_heartbeat(p_session_id, p_visitor_id, p_seconds, p_path, p_user_agent)` | `anon`, `authenticated` | `void` — upserts guarded by matching `visitor_id` |
| `get_admin_usage_overview()` | `anon`, `authenticated` (revoke to lock, see above) | JSON `{ generated_at, totals, visitors[] }` with masked emails, no financial data |

The `on_auth_user_created` trigger on `auth.users` copies `raw_user_meta_data.full_name` (falling back to the email prefix) and `preferred_currency` into a new `profiles` row; the app also self-heals a missing profile on first load.

---

## Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Login page says "Local · saved in this browser" | `VITE_SUPABASE_*` env vars are not set | Create `.env.local` from `.env.example`, add both keys, restart the dev server (and redeploy on Vercel) |
| "The database isn't ready yet…" or `/admin` shows the error state after connecting Supabase | SQL migration hasn't been run, or PostgREST hasn't reloaded | Run `supabase/migrations/20270101000000_init.sql` in the SQL Editor (it ends with `notify pgrst, 'reload schema'`) |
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

- **`/admin` is public by design** — it exposes usage metadata (including names and masked emails) to anyone with the URL. See [Locking down `/admin`](#locking-down-admin-optional) to restrict it.
- **Local mode is single-device mode**, not a sync or backup service: data and password hashes live in the browser's `localStorage`. Use Supabase for real multi-device accounts.
- **Static FX rates** in `src/config/app.ts` are indicative values for offline use, not live market rates.
- **Validation is mirrored in the database**: title length, positive amounts with a sane upper bound, currency allow-list, and category/type consistency are all Postgres check constraints as well as form rules.
- **The Supabase anon key is safe to ship** — RLS is the gate. Never expose the `service_role` key or SMTP credentials in `VITE_*` variables.
- **Heartbeat abuse**: `record_usage_heartbeat` clamps each call to 120 seconds and validates the visitor id, but there is no per-visitor rate limit; for a high-traffic production deployment consider adding one or routing heartbeats through an Edge Function.
- Built with React 19, React Router 7, Recharts 3, lucide-react, Supabase JS and a hand-rolled CSS design system (no UI kit).
