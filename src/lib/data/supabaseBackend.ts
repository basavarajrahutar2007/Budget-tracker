import { createClient, type User } from '@supabase/supabase-js';
import { APP_CONFIG, CURRENCIES } from '../../config/app';
import type {
  AdminUsageOverview,
  AdminVisitor,
  AuthUser,
  BudgetBackend,
  CategoryId,
  CurrencyCode,
  Profile,
  Transaction,
  TransactionInput,
} from '../../types';
import { describeDevice } from '../device';
import { AppError, mapAuthError } from './errors';

/* ─────────────────────────────────────────────────────────────
   Supabase backend — real Auth, Postgres and RLS.
   Credentials come from VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY.
   The anon key is public by design; Row Level Security is what
   keeps every user's transactions private.
   ───────────────────────────────────────────────────────────── */

interface ProfileRow {
  id: string;
  full_name: string | null;
  preferred_currency: string | null;
  created_at: string;
}

interface TransactionRow {
  id: string;
  title: string;
  amount: number | string;
  type: string;
  category: string;
  currency: string;
  occurred_on: string;
  created_at: string;
}

interface RawAdminVisitor {
  visitor_id?: string;
  display_name?: string | null;
  email?: string | null;
  is_registered?: boolean;
  session_count?: number;
  total_seconds?: number;
  first_seen_at?: string;
  last_seen_at?: string;
  user_agent?: string | null;
}

interface RawAdminOverview {
  generated_at?: string;
  totals?: {
    visitors?: number;
    registered_visitors?: number;
    sessions?: number;
    total_seconds?: number;
    active_today?: number;
    active_now?: number;
  } | null;
  visitors?: RawAdminVisitor[] | null;
}

function isCurrency(value: string | null | undefined): value is CurrencyCode {
  return Boolean(value && value in CURRENCIES);
}

function redirectUrl(path: string): string {
  return `${window.location.origin}${path}`;
}

function toAuthUser(user: User): AuthUser {
  const metadata = (user.user_metadata ?? {}) as Record<string, unknown>;
  const metaName = typeof metadata.full_name === 'string' ? metadata.full_name.trim() : '';
  const fallbackName = user.email ? user.email.split('@')[0] : 'Friend';
  return {
    id: user.id,
    email: user.email ?? '',
    fullName: metaName || fallbackName,
    isAdmin: false,
  };
}

function mapTransaction(row: TransactionRow): Transaction {
  return {
    id: row.id,
    title: row.title,
    amount: Number(row.amount),
    type: row.type === 'income' ? 'income' : 'expense',
    category: row.category as CategoryId,
    currency: (isCurrency(row.currency) ? row.currency : 'INR') as CurrencyCode,
    occurredOn: row.occurred_on,
    createdAt: row.created_at,
  };
}

function mapProfile(row: ProfileRow, fallback: AuthUser): Profile {
  return {
    id: row.id,
    fullName: row.full_name?.trim() || fallback.fullName,
    email: fallback.email,
    preferredCurrency: isCurrency(row.preferred_currency)
      ? row.preferred_currency
      : APP_CONFIG.defaultCurrency,
    createdAt: row.created_at,
  };
}

function mapDataError(
  error: { code?: string; message?: string } | null | undefined,
  fallback: string,
): AppError {
  const code = error?.code ?? '';
  const message = (error?.message ?? '').toLowerCase();

  if (
    message.includes('failed to fetch') ||
    message.includes('networkerror') ||
    message.includes('load failed')
  ) {
    return new AppError('network', 'We couldn’t reach the server. Check your connection and try again.');
  }
  if (code === '23514' || code === '23502' || code === '22P02' || code === '23503') {
    return new AppError('invalid_input', 'Those details didn’t pass validation. Please check the form and try again.');
  }
  if (code === '42501' || code === '42P01' || code === 'PGRST205' || message.includes('permission denied')) {
    return new AppError('unknown', 'The database isn’t ready yet. Please make sure the Supabase migration has been applied.');
  }
  return new AppError('unknown', fallback);
}

const TRANSACTION_COLUMNS =
  'id, title, amount, type, category, currency, occurred_on, created_at';

export function createSupabaseBackend(url: string, anonKey: string): BudgetBackend {
  const supabase = createClient(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      // Redirects are handled explicitly by /auth/callback and /reset-password,
      // so the client never races the router or the hash tokens.
      detectSessionInUrl: false,
      flowType: 'implicit',
    },
  });

  /**
   * Adds the owner flag from the `app_admins` allow-list. The RPC answers only
   * for the caller (auth.uid()); if the SQL migration has not been applied yet
   * the call fails safely and the user is treated as a regular member.
   */
  async function hydrateUser(user: User): Promise<AuthUser> {
    const base = toAuthUser(user);
    try {
      const { data, error } = await supabase.rpc('is_current_user_admin');
      if (error) {
        console.warn('[paisa] Owner check failed:', error.message);
        return { ...base, isAdmin: false, adminCheckError: error.message };
      }
      return { ...base, isAdmin: data === true, adminCheckError: null };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unexpected error';
      console.warn('[paisa] Owner check failed:', message);
      return { ...base, isAdmin: false, adminCheckError: message };
    }
  }

  return {
    mode: 'supabase',

    auth: {
      async getSession() {
        const { data, error } = await supabase.auth.getSession();
        if (error || !data.session?.user) return null;
        return hydrateUser(data.session.user);
      },

      onAuthStateChange(callback) {
        let active = true;
        const { data } = supabase.auth.onAuthStateChange((_event, session) => {
          if (!session?.user) {
            if (active) callback(null);
            return;
          }
          const user = session.user;
          // Defer the RPC: supabase-js holds an internal auth lock while this
          // callback runs, so calling another Supabase method synchronously
          // here can deadlock.
          window.setTimeout(() => {
            if (!active) return;
            void hydrateUser(user).then((nextUser) => {
              if (active) callback(nextUser);
            });
          }, 0);
        });
        return () => {
          active = false;
          data.subscription.unsubscribe();
        };
      },

      async signIn(email, password) {
        const normalizedEmail = email.trim().toLowerCase();
        if (!normalizedEmail || !password) {
          throw new AppError('invalid_credentials', 'Please enter your email and password.');
        }
        const { data, error } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });
        if (error) throw mapAuthError(error);
        if (!data.user) {
          throw new AppError('unknown', 'We couldn’t sign you in. Please try again.');
        }
        if (!data.user.email_confirmed_at) {
          await supabase.auth.signOut();
          throw new AppError(
            'email_unverified',
            'Please verify your email first. We can send you a fresh link.',
          );
        }
        return hydrateUser(data.user);
      },

      async signUp(fullName, email, password) {
        const cleanName = fullName.trim();
        const normalizedEmail = email.trim().toLowerCase();

        if (cleanName.length < 2 || cleanName.length > 80) {
          throw new AppError('invalid_input', 'Please enter your name (2–80 characters).');
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizedEmail)) {
          throw new AppError('invalid_input', 'Please enter a valid email address.');
        }
        if (password.length < 8) {
          throw new AppError('weak_password', 'Use at least 8 characters for your password.');
        }
        if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
          throw new AppError('weak_password', 'Use at least one letter and one number in your password.');
        }

        const { data, error } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: {
            data: {
              full_name: cleanName,
              preferred_currency: APP_CONFIG.defaultCurrency,
            },
            emailRedirectTo: redirectUrl('/auth/callback'),
          },
        });
        if (error) throw mapAuthError(error);

        // Supabase intentionally hides whether an email exists. When it does,
        // `identities` comes back empty — keep the response generic too.
        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          return {
            needsVerification: true,
            message:
              'If this email is already registered, sign in instead. Otherwise, check your inbox for the verification link.',
          };
        }

        // In case "Confirm email" was turned off in the Supabase dashboard,
        // still never let an unverified account straight into the app.
        if (data.session && !data.user?.email_confirmed_at) {
          await supabase.auth.signOut();
        }

        if (data.session && data.user?.email_confirmed_at) {
          return { needsVerification: false, user: await hydrateUser(data.user) };
        }

        return {
          needsVerification: true,
          message: 'We sent a verification link to your inbox. Click it to activate your account.',
        };
      },

      async signOut() {
        const { error } = await supabase.auth.signOut();
        if (error) {
          // Even if the network call fails, clear the local session so the UI can recover.
          await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
          throw mapAuthError(error);
        }
      },

      async resendVerification(email) {
        const normalizedEmail = email.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizedEmail)) {
          throw new AppError('invalid_input', 'Please enter a valid email address.');
        }
        const { error } = await supabase.auth.resend({
          type: 'signup',
          email: normalizedEmail,
          options: { emailRedirectTo: redirectUrl('/auth/callback') },
        });
        if (error) throw mapAuthError(error);
      },

      async requestPasswordReset(email) {
        const normalizedEmail = email.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizedEmail)) {
          throw new AppError('invalid_input', 'Please enter a valid email address.');
        }
        const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
          redirectTo: redirectUrl('/reset-password'),
        });
        if (error) throw mapAuthError(error);
      },

      async completeAuthRedirect(search, hash) {
        const searchParams = new URLSearchParams(search);
        const hashParams = new URLSearchParams(hash.replace(/^#/, ''));

        const urlError =
          searchParams.get('error_description') ||
          hashParams.get('error_description') ||
          searchParams.get('error') ||
          hashParams.get('error');
        if (urlError) {
          throw new AppError(
            'invalid_credentials',
            'That link has expired or was already used. Please request a new one.',
          );
        }

        const code = searchParams.get('code');
        if (code) {
          const { data, error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) {
            // The code may already have been consumed (e.g. effects re-running in
            // development). If a session now exists, treat the redirect as done.
            const { data: existing } = await supabase.auth.getSession();
            if (existing.session?.user) return hydrateUser(existing.session.user);
            throw mapAuthError(error);
          }
          return data.user ? hydrateUser(data.user) : null;
        }

        const accessToken = hashParams.get('access_token');
        const refreshToken = hashParams.get('refresh_token');
        if (accessToken && refreshToken) {
          const { data, error } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (error) throw mapAuthError(error);
          return data.user ? hydrateUser(data.user) : null;
        }

        const { data } = await supabase.auth.getSession();
        return data.session?.user ? hydrateUser(data.session.user) : null;
      },

      async updatePassword(password) {
        if (password.length < 8) {
          throw new AppError('weak_password', 'Use at least 8 characters for your password.');
        }
        if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
          throw new AppError('weak_password', 'Use at least one letter and one number in your password.');
        }
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw mapAuthError(error);
      },
    },

    transactions: {
      async list(userId) {
        const { data, error } = await supabase
          .from('transactions')
          .select(TRANSACTION_COLUMNS)
          .eq('user_id', userId)
          .order('occurred_on', { ascending: false })
          .order('created_at', { ascending: false });
        if (error) throw mapDataError(error, 'We couldn’t load your transactions. Please try again.');
        return ((data ?? []) as TransactionRow[]).map(mapTransaction);
      },

      async create(userId, input: TransactionInput) {
        const payload = {
          user_id: userId,
          title: input.title.trim(),
          amount: Math.round(input.amount * 100) / 100,
          type: input.type,
          category: input.category,
          currency: input.currency,
          occurred_on: input.occurredOn,
        };
        const { data, error } = await supabase
          .from('transactions')
          .insert(payload)
          .select(TRANSACTION_COLUMNS)
          .single();
        if (error) throw mapDataError(error, 'We couldn’t add that transaction. Please try again.');
        return mapTransaction(data as TransactionRow);
      },

      async remove(userId, id) {
        const { data, error } = await supabase
          .from('transactions')
          .delete()
          .eq('user_id', userId)
          .eq('id', id)
          .select('id');
        if (error) throw mapDataError(error, 'We couldn’t delete that transaction. Please try again.');
        if (!data || data.length === 0) {
          throw new AppError('not_found', 'That transaction no longer exists.');
        }
      },
    },

    profile: {
      async get(user) {
        const { data, error } = await supabase
          .from('profiles')
          .select('id, full_name, preferred_currency, created_at')
          .eq('id', user.id)
          .maybeSingle();
        if (error) throw mapDataError(error, 'We couldn’t load your profile. Please try again.');

        if (data) return mapProfile(data as ProfileRow, user);

        // Self-heal for accounts created before the trigger existed.
        const { error: upsertError } = await supabase.from('profiles').upsert(
          {
            id: user.id,
            full_name: user.fullName,
            preferred_currency: APP_CONFIG.defaultCurrency,
          },
          { onConflict: 'id', ignoreDuplicates: true },
        );
        if (upsertError) {
          console.warn('[paisa] Could not create missing profile row.', upsertError.message);
        }
        return {
          id: user.id,
          fullName: user.fullName,
          email: user.email,
          preferredCurrency: APP_CONFIG.defaultCurrency,
          createdAt: new Date().toISOString(),
        };
      },

      async updatePreferredCurrency(userId, currency) {
        if (!CURRENCIES[currency]) {
          throw new AppError('invalid_input', 'Unsupported currency.');
        }
        const { data, error } = await supabase
          .from('profiles')
          .update({ preferred_currency: currency })
          .eq('id', userId)
          .select('id');
        if (error) throw mapDataError(error, 'We couldn’t save your currency preference.');
        if (!data || data.length === 0) {
          const { error: upsertError } = await supabase.from('profiles').upsert(
            { id: userId, preferred_currency: currency },
            { onConflict: 'id' },
          );
          if (upsertError) {
            throw mapDataError(upsertError, 'We couldn’t save your currency preference.');
          }
        }
      },
    },

    usage: {
      async heartbeat(payload) {
        const { error } = await supabase.rpc('record_usage_heartbeat', {
          p_session_id: payload.sessionId,
          p_visitor_id: payload.visitorId,
          p_seconds: Math.max(0, Math.min(120, Math.round(payload.seconds || 0))),
          p_path: payload.path.slice(0, 120),
          p_user_agent: payload.userAgent.slice(0, 300),
        });
        if (error) throw new AppError('unknown', 'Usage heartbeat failed.');
      },

      async adminOverview(): Promise<AdminUsageOverview> {
        const { data, error } = await supabase.rpc('get_admin_usage_overview');
        if (error) {
          const code = error.code ?? '';
          const message = (error.message ?? '').toLowerCase();
          console.error('[paisa] Admin overview RPC failed:', error.message);

          if (
            code === '42501' ||
            message.includes('admin access required') ||
            message.includes('permission denied')
          ) {
            throw new AppError('forbidden', 'Only the app owner can view usage analytics.');
          }
          if (
            code === 'PGRST202' ||
            code === '42883' ||
            code === '42P01' ||
            code === 'PGRST205' ||
            message.includes('could not find the function') ||
            message.includes('does not exist')
          ) {
            throw new AppError(
              'unknown',
              'Usage analytics aren’t set up yet. Run the updated Supabase SQL migration, then try again.',
            );
          }
          throw new AppError(
            'unknown',
            'We couldn’t load usage analytics. Please try again in a moment.',
          );
        }

        const raw = (data ?? {}) as RawAdminOverview;
        const visitors: AdminVisitor[] = (raw.visitors ?? []).map((entry) => ({
          visitorId: entry.visitor_id ?? '',
          displayName: entry.display_name ?? null,
          email: entry.email ?? null,
          isRegistered: Boolean(entry.is_registered),
          sessionCount: Number(entry.session_count ?? 0),
          totalSeconds: Number(entry.total_seconds ?? 0),
          firstSeenAt: entry.first_seen_at ?? new Date().toISOString(),
          lastSeenAt: entry.last_seen_at ?? new Date().toISOString(),
          device: describeDevice(entry.user_agent),
        }));

        const totalSeconds = Number(raw.totals?.total_seconds ?? 0);

        return {
          generatedAt: raw.generated_at ?? new Date().toISOString(),
          totals: {
            visitors: Number(raw.totals?.visitors ?? visitors.length),
            registeredVisitors: Number(raw.totals?.registered_visitors ?? 0),
            sessions: Number(raw.totals?.sessions ?? 0),
            totalSeconds,
            avgSecondsPerVisitor: visitors.length
              ? Math.round(totalSeconds / visitors.length)
              : 0,
            activeToday: Number(raw.totals?.active_today ?? 0),
            activeNow: Number(raw.totals?.active_now ?? 0),
          },
          visitors,
        };
      },
    },
  };
}
