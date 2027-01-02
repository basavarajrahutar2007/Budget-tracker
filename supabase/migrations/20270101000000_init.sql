-- ═══════════════════════════════════════════════════════════════════════════
-- Paisa — initial schema, Row Level Security and privacy-first usage RPCs
-- ═══════════════════════════════════════════════════════════════════════════
-- Run this once in the Supabase SQL Editor (or `supabase db push`).
-- It is written to be safely re-runnable. If you ran an older version of this
-- file, run this one again: it replaces the old public admin RPC and revokes
-- anonymous access to it.
--
-- Security model in one paragraph:
--   • profiles + transactions are private. RLS only lets an authenticated
--     user read/write rows where user_id = auth.uid(). `anon` has no access.
--   • usage_sessions holds ONLY visit metadata (random visitor id, timestamps,
--     seconds, path, user agent). It is never linked to amounts, titles,
--     categories or notes. Clients can't read or write it directly; two
--     SECURITY DEFINER functions are the only doors in and out.
--   • app_admins is the owner allow-list for /admin. It is invisible to every
--     API client and can only be edited from the SQL Editor / service role.
--     get_admin_usage_overview() refuses anyone whose auth.uid() is not in it.
--     It returns visit metadata and member name/email — never anything from
--     the transactions table.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. profiles ────────────────────────────────────────────────────────────

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  preferred_currency text not null default 'INR'
    check (preferred_currency in ('INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'AUD', 'CAD', 'JPY')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is 'Private display profile. A user can only read/write their own row.';

alter table public.profiles enable row level security;

drop policy if exists "Profiles are viewable by owner" on public.profiles;
create policy "Profiles are viewable by owner"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "Profiles are insertable by owner" on public.profiles;
create policy "Profiles are insertable by owner"
  on public.profiles for insert
  to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists "Profiles are updatable by owner" on public.profiles;
create policy "Profiles are updatable by owner"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

revoke all on table public.profiles from anon, authenticated;
grant select, insert, update on table public.profiles to authenticated;

-- ── 2. transactions ────────────────────────────────────────────────────────

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null
    check (char_length(btrim(title)) between 1 and 80),
  amount numeric(14, 2) not null
    check (amount > 0 and amount <= 999999999999.99),
  type text not null
    check (type in ('income', 'expense')),
  category text not null
    check (category in ('food', 'travel', 'bills', 'shopping', 'salary', 'other')),
  currency text not null
    check (currency in ('INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'AUD', 'CAD', 'JPY')),
  occurred_on date not null default current_date,
  created_at timestamptz not null default now(),
  -- Categories must make sense for the transaction type:
  --   income  → salary, other
  --   expense → food, travel, bills, shopping, other
  constraint transactions_category_matches_type check (
    (type = 'income' and category in ('salary', 'other'))
    or (type = 'expense' and category in ('food', 'travel', 'bills', 'shopping', 'other'))
  )
);

comment on table public.transactions is 'Private ledger. RLS restricts every row to its owner (auth.uid()).';

create index if not exists transactions_user_occurred_idx
  on public.transactions (user_id, occurred_on desc, created_at desc);

alter table public.transactions enable row level security;

drop policy if exists "Transactions are viewable by owner" on public.transactions;
create policy "Transactions are viewable by owner"
  on public.transactions for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Transactions are insertable by owner" on public.transactions;
create policy "Transactions are insertable by owner"
  on public.transactions for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Transactions are updatable by owner" on public.transactions;
create policy "Transactions are updatable by owner"
  on public.transactions for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Transactions are deletable by owner" on public.transactions;
create policy "Transactions are deletable by owner"
  on public.transactions for delete
  to authenticated
  using ((select auth.uid()) = user_id);

revoke all on table public.transactions from anon, authenticated;
grant select, insert, update, delete on table public.transactions to authenticated;

-- ── 3. updated_at helper + triggers ────────────────────────────────────────

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Create a profile row automatically whenever Supabase Auth creates a user.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
  v_currency text;
begin
  v_name := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), '');
  if v_name is null then
    v_name := split_part(coalesce(new.email, 'Friend'), '@', 1);
  end if;

  v_currency := coalesce(new.raw_user_meta_data ->> 'preferred_currency', 'INR');
  if v_currency not in ('INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'AUD', 'CAD', 'JPY') then
    v_currency := 'INR';
  end if;

  insert into public.profiles (id, full_name, preferred_currency)
  values (new.id, left(v_name, 80), v_currency)
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Trigger + helper functions are never called directly by API clients.
revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;

-- ── 4. app_admins (owner allow-list for /admin) ────────────────────────────
-- The app owner adds their own auth user id here from the SQL Editor:
--
--   insert into public.app_admins (user_id)
--   select id from auth.users where email = 'you@example.com'
--   on conflict (user_id) do nothing;
--
-- There are no policies and no grants: the anon/authenticated API roles can
-- never read or change this table, so nobody can promote themselves.

create table if not exists public.app_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

comment on table public.app_admins is
  'Owner allow-list for /admin. Managed only from the SQL Editor / service role.';

alter table public.app_admins enable row level security;

-- No policies on purpose: anon + authenticated get zero direct access.
revoke all on table public.app_admins from anon, authenticated;

-- ── 5. usage_sessions (metadata only — never financial data) ───────────────

create table if not exists public.usage_sessions (
  id uuid primary key,
  visitor_id text not null
    check (visitor_id ~ '^[A-Za-z0-9_-]{8,64}$'),
  user_id uuid references auth.users (id) on delete set null,
  started_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  duration_seconds integer not null default 0
    check (duration_seconds >= 0 and duration_seconds <= 31536000),
  entry_path text,
  user_agent text
);

comment on table public.usage_sessions is
  'Privacy-first visit metadata for the owner-only /admin portal. No financial data.';

create index if not exists usage_sessions_visitor_idx
  on public.usage_sessions (visitor_id);
create index if not exists usage_sessions_user_idx
  on public.usage_sessions (user_id);
create index if not exists usage_sessions_last_seen_idx
  on public.usage_sessions (last_seen_at desc);

alter table public.usage_sessions enable row level security;

-- No policies on purpose: anon + authenticated get zero direct access.
revoke all on table public.usage_sessions from anon, authenticated;

-- ── 6. record_usage_heartbeat ──────────────────────────────────────────────
-- Called by the app every ~15s while a tab is visible. The client cannot
-- choose which row to touch: a session id can only be updated by the same
-- visitor id that created it. Seconds are clamped per call (0–120).

create or replace function public.record_usage_heartbeat(
  p_session_id uuid,
  p_visitor_id text,
  p_seconds integer default 0,
  p_path text default '/',
  p_user_agent text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_seconds integer := least(greatest(coalesce(p_seconds, 0), 0), 120);
  v_path text := left(coalesce(nullif(btrim(coalesce(p_path, '')), ''), '/'), 120);
  v_agent text := left(nullif(btrim(coalesce(p_user_agent, '')), ''), 300);
  v_uid uuid := auth.uid();
begin
  -- Ignore malformed pings rather than erroring (tracking is best-effort).
  if p_session_id is null or p_visitor_id is null then
    return;
  end if;
  if p_visitor_id !~ '^[A-Za-z0-9_-]{8,64}$' then
    return;
  end if;

  -- A stale JWT for a deleted user shouldn't break the FK.
  if v_uid is not null and not exists (select 1 from auth.users where id = v_uid) then
    v_uid := null;
  end if;

  insert into public.usage_sessions (
    id, visitor_id, user_id, started_at, last_seen_at, duration_seconds, entry_path, user_agent
  )
  values (
    p_session_id, p_visitor_id, v_uid, now(), now(), v_seconds, v_path, v_agent
  )
  on conflict (id) do update
    set last_seen_at = now(),
        duration_seconds = least(
          public.usage_sessions.duration_seconds + v_seconds,
          31536000
        ),
        user_id = coalesce(v_uid, public.usage_sessions.user_id),
        user_agent = coalesce(excluded.user_agent, public.usage_sessions.user_agent)
    where public.usage_sessions.visitor_id = excluded.visitor_id;
end;
$$;

revoke all on function public.record_usage_heartbeat(uuid, text, integer, text, text)
  from public, anon, authenticated;
grant execute on function public.record_usage_heartbeat(uuid, text, integer, text, text)
  to anon, authenticated;

-- ── 7. is_current_user_admin ───────────────────────────────────────────────
-- Tiny boolean helper so the frontend knows whether to show the owner admin
-- link. It only reveals the caller's own status; it never exposes the list.

create or replace function public.is_current_user_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.app_admins a where a.user_id = auth.uid()
  );
$$;

revoke all on function public.is_current_user_admin() from public, anon, authenticated;
grant execute on function public.is_current_user_admin() to authenticated;

-- ── 8. get_admin_usage_overview (owner only) ───────────────────────────────
-- Powers /admin. Refuses anyone whose auth.uid() is not in app_admins, and is
-- not executable by `anon` at all. Returns ONLY:
--   visitor id, display name + email (registered members), membership,
--   visit count, time spent, first/last seen timestamps, user-agent string.
-- It never reads public.transactions or any financial data.

create or replace function public.get_admin_usage_overview()
returns json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_result json;
begin
  if auth.uid() is null
     or not exists (
       select 1 from public.app_admins a where a.user_id = auth.uid()
     ) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  with aggregated as (
    select
      s.visitor_id,
      (array_agg(s.user_id order by s.last_seen_at desc)
        filter (where s.user_id is not null))[1] as user_id,
      count(*)::integer as session_count,
      least(sum(s.duration_seconds), 31536000)::bigint as total_seconds,
      min(s.started_at) as first_seen_at,
      max(s.last_seen_at) as last_seen_at,
      (array_agg(s.user_agent order by s.last_seen_at desc)
        filter (where s.user_agent is not null))[1] as user_agent
    from public.usage_sessions s
    group by s.visitor_id
  ),
  enriched as (
    select
      a.visitor_id,
      a.user_id,
      (a.user_id is not null) as is_registered,
      nullif(btrim(coalesce(p.full_name, '')), '') as display_name,
      u.email::text as email,
      a.session_count,
      a.total_seconds,
      a.first_seen_at,
      a.last_seen_at,
      a.user_agent
    from aggregated a
    left join public.profiles p on p.id = a.user_id
    left join auth.users u on u.id = a.user_id
  ),
  totals as (
    select
      count(*)::integer as visitors,
      count(*) filter (where is_registered)::integer as registered_visitors,
      coalesce(sum(session_count), 0)::integer as sessions,
      coalesce(sum(total_seconds), 0)::bigint as total_seconds,
      count(*) filter (where last_seen_at >= date_trunc('day', now()))::integer as active_today,
      count(*) filter (where last_seen_at >= now() - interval '2 minutes')::integer as active_now
    from enriched
  )
  select json_build_object(
    'generated_at', now(),
    'totals', json_build_object(
      'visitors', t.visitors,
      'registered_visitors', t.registered_visitors,
      'sessions', t.sessions,
      'total_seconds', t.total_seconds,
      'active_today', t.active_today,
      'active_now', t.active_now
    ),
    'visitors', coalesce(
      (
        select json_agg(
          json_build_object(
            'visitor_id', e.visitor_id,
            'display_name', e.display_name,
            'email', e.email,
            'is_registered', e.is_registered,
            'session_count', e.session_count,
            'total_seconds', e.total_seconds,
            'first_seen_at', e.first_seen_at,
            'last_seen_at', e.last_seen_at,
            'user_agent', e.user_agent
          )
          order by e.last_seen_at desc
        )
        from enriched e
      ),
      '[]'::json
    )
  )
  into v_result
  from totals t;

  return v_result;
end;
$$;

revoke all on function public.get_admin_usage_overview() from public, anon, authenticated;
grant execute on function public.get_admin_usage_overview() to authenticated;

-- ── 9. Ask PostgREST to pick up the new functions immediately ──────────────

notify pgrst, 'reload schema';

-- ═══════════════════════════════════════════════════════════════════════════
-- Done. Next steps (full detail in README):
--   1. Authentication → Sign In / Providers → Email: enable it and turn
--      "Confirm email" ON.
--   2. Authentication → URL Configuration: set the Site URL and add
--        https://<your-domain>/auth/callback
--        https://<your-domain>/reset-password
--        http://localhost:5173/auth/callback
--        http://localhost:5173/reset-password
--   3. In the deployed app, sign up with the account that should own /admin,
--      verify the email, then run this once in the SQL Editor:
--        insert into public.app_admins (user_id)
--        select id from auth.users where email = 'you@example.com'
--        on conflict (user_id) do nothing;
-- ═══════════════════════════════════════════════════════════════════════════
