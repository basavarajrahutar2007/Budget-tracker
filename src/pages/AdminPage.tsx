import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  Eye,
  EyeOff,
  Info,
  Loader2,
  Lock,
  LockKeyhole,
  LogIn,
  Mail,
  Monitor,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import { Brand } from '../components/Brand';
import { ThemeToggle } from '../components/ThemeToggle';
import { APP_CONFIG } from '../config/app';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { backend, backendMode } from '../lib/data';
import { AppError } from '../lib/data/errors';
import { isMobileDeviceLabel } from '../lib/device';
import {
  errorMessage,
  firstName,
  formatDuration,
  formatRelativeTime,
  initials,
} from '../lib/format';
import type { AdminUsageOverview, AdminVisitor } from '../types';

type VisitorFilter = 'all' | 'member' | 'guest';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const FILTER_LABELS: Array<{ value: VisitorFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'member', label: 'Members' },
  { value: 'guest', label: 'Guests' },
];

function guestLabel(visitor: AdminVisitor): string {
  const compact = visitor.visitorId.replace(/[^a-zA-Z0-9]/g, '');
  return `Guest · ${compact.slice(-6).toUpperCase() || 'VISITOR'}`;
}

function visitorName(visitor: AdminVisitor): string {
  if (visitor.isRegistered) return visitor.displayName?.trim() || 'Member';
  return guestLabel(visitor);
}

function visitorSecondary(visitor: AdminVisitor): string {
  if (visitor.isRegistered) return visitor.email ?? 'Signed-in member';
  return 'Browsed without an account';
}

function formatShortDate(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function formatClockTime(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatFullTimestamp(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

interface AdminLockedProps {
  signedInEmail: string | null;
  adminCheckError?: string | null;
}

/**
 * Shown to everyone who is not the signed-in app owner. Never loads any data.
 * Includes its own owner sign-in form so the portal can be unlocked right here;
 * the database still refuses the overview RPC for anyone outside app_admins.
 */
function AdminLocked({ signedInEmail, adminCheckError = null }: AdminLockedProps) {
  const { signIn, signOut, resendVerification } = useAuth();
  const { toast } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [resendNote, setResendNote] = useState<string | null>(null);
  const [lastTriedEmail, setLastTriedEmail] = useState<string | null>(null);
  const [copiedSql, setCopiedSql] = useState(false);
  const submittingRef = useRef(false);

  const isSupabase = backendMode === 'supabase';
  const guideEmail = signedInEmail ?? lastTriedEmail;
  const safeGuideEmail = (guideEmail ?? '').replace(/'/g, "''");
  const ownerSql = `insert into public.app_admins (user_id)
select id from auth.users where email = '${safeGuideEmail}'
on conflict (user_id) do nothing;`;

  const copyOwnerSql = async () => {
    try {
      await navigator.clipboard.writeText(ownerSql);
      setCopiedSql(true);
      toast('SQL copied. Paste it into the Supabase SQL Editor and run it.', 'success');
      window.setTimeout(() => setCopiedSql(false), 2500);
    } catch {
      toast('Couldn’t copy automatically — select the SQL and copy it manually.', 'error');
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingRef.current) return;

    setFormError(null);
    setResendNote(null);
    setUnverifiedEmail(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setFormError('Enter the owner email address.');
      return;
    }
    if (!EMAIL_RE.test(cleanEmail)) {
      setFormError('Enter a valid email address.');
      return;
    }
    if (!password) {
      setFormError('Enter the owner password.');
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const nextUser = await signIn(cleanEmail, password);
      if (!nextUser.isAdmin) {
        // A regular member account is not allowed here. Drop that session so
        // the admin portal never stays signed in as a non-owner.
        try {
          await signOut();
        } catch {
          // Best-effort — the lock screen stays up either way.
        }
        setLastTriedEmail(cleanEmail);
        setPassword('');
        setFormError(
          nextUser.adminCheckError
            ? 'You signed in, but the owner check couldn’t run. Make sure the latest Supabase SQL migration has been applied, then try again.'
            : 'That account isn’t the owner account. Sign in with the owner email and password.',
        );
        return;
      }
      setLastTriedEmail(null);
      toast(`Welcome back, ${firstName(nextUser.fullName)}. Owner access granted.`, 'success');
      // AuthContext now holds the owner user, so AdminPage unlocks itself.
    } catch (err) {
      if (err instanceof AppError && err.code === 'email_unverified') {
        setUnverifiedEmail(cleanEmail);
      }
      setFormError(errorMessage(err, 'We couldn’t sign you in. Please try again.'));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (!unverifiedEmail || resending) return;
    setResending(true);
    setResendNote(null);
    try {
      await resendVerification(unverifiedEmail);
      setResendNote('Verification email sent. Open the link in your inbox, then sign in here.');
    } catch (err) {
      setFormError(
        errorMessage(err, 'We couldn’t resend the verification email. Please try again.'),
      );
    } finally {
      setResending(false);
    }
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    setFormError(null);
    setResendNote(null);
    try {
      await signOut();
    } catch (err) {
      setFormError(errorMessage(err, 'We couldn’t sign you out. Please try again.'));
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <section
      className="load-error card admin-locked"
      aria-labelledby="admin-locked-title"
    >
      <span className="icon-tile icon-tile--amber" aria-hidden="true">
        <LockKeyhole size={22} strokeWidth={2} />
      </span>
      <p className="eyebrow">Owner-only area</p>
      <h1 id="admin-locked-title">Usage admin is private.</h1>
      <p>
        Only the {APP_CONFIG.name} owner can sign in here to see who visited and how long
        they stayed. Everyone else sees this lock screen.
      </p>

      {signedInEmail && (
        <>
          <p className="admin-locked__note">
            You’re signed in as <strong>{signedInEmail}</strong>, which isn’t the owner
            account.
          </p>
          <div className="admin-locked__actions">
            <Link to="/dashboard" className="btn btn-outline btn-sm">
              <ArrowLeft size={15} strokeWidth={2.2} aria-hidden="true" />
              Back to dashboard
            </Link>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => void handleSignOut()}
              disabled={signingOut}
            >
              {signingOut ? (
                <Loader2 size={15} className="spin" aria-hidden="true" />
              ) : (
                <UserRound size={15} strokeWidth={2.1} aria-hidden="true" />
              )}
              {signingOut ? 'Signing out…' : 'Sign out'}
            </button>
          </div>
        </>
      )}

      <div className="admin-login__divider" aria-hidden="true">
        <span>Owner sign in</span>
      </div>

      <form className="auth-form admin-owner-form" onSubmit={handleSubmit} noValidate>
        {formError && (
          <div className="form-alert form-alert--error" role="alert">
            <AlertCircle size={16} aria-hidden="true" />
            <div className="form-alert__body">
              <span>{formError}</span>
              {unverifiedEmail && (
                <button
                  type="button"
                  className="form-alert__action"
                  onClick={() => void handleResend()}
                  disabled={resending}
                >
                  {resending ? 'Sending…' : 'Resend verification email'}
                </button>
              )}
            </div>
          </div>
        )}

        {resendNote && (
          <div className="form-alert form-alert--success" role="status">
            <CheckCircle2 size={16} aria-hidden="true" />
            <div className="form-alert__body">
              <span>{resendNote}</span>
            </div>
          </div>
        )}

        <div className="field">
          <label htmlFor="admin-email">Owner email</label>
          <div className="input-shell">
            <Mail size={17} strokeWidth={2} aria-hidden="true" />
            <input
              id="admin-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="owner@example.com"
              autoComplete="username"
              inputMode="email"
              autoCapitalize="none"
              spellCheck={false}
              disabled={submitting}
            />
          </div>
        </div>

        <div className="field">
          <div className="field__label-row">
            <label htmlFor="admin-password">Password</label>
            {!signedInEmail && (
              <Link to="/login?mode=forgot" className="auth-inline-link">
                Forgot password?
              </Link>
            )}
          </div>
          <div className="input-shell">
            <Lock size={17} strokeWidth={2} aria-hidden="true" />
            <input
              id="admin-password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Your password"
              autoComplete="current-password"
              disabled={submitting}
            />
            <button
              type="button"
              className="input-shell__toggle"
              onClick={() => setShowPassword((current) => !current)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
            >
              {showPassword ? (
                <EyeOff size={17} aria-hidden="true" />
              ) : (
                <Eye size={17} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        <button
          type="submit"
          className="btn btn-primary btn-lg btn-block"
          disabled={submitting}
        >
          {submitting ? (
            <Loader2 size={18} className="spin" aria-hidden="true" />
          ) : (
            <LogIn size={17} strokeWidth={2.2} aria-hidden="true" />
          )}
          {submitting ? 'Checking owner account…' : 'Sign in as owner'}
        </button>
      </form>

      <div className="admin-diagnose">
        <p className="admin-diagnose__title">
          <Info size={15} strokeWidth={2.2} aria-hidden="true" />
          {isSupabase
            ? 'Connected to Supabase'
            : 'Local mode · not connected to Supabase'}
        </p>

        {isSupabase ? (
          adminCheckError ? (
            <p className="admin-diagnose__text">
              The owner check couldn’t run: <code>{adminCheckError}</code>. Open the Supabase
              SQL Editor, run the full{' '}
              <code>supabase/migrations/20270101000000_init.sql</code> file, then reload this
              page.
            </p>
          ) : guideEmail ? (
            <>
              <p className="admin-diagnose__text">
                <strong>{guideEmail}</strong> signed in, but this account isn’t in the{' '}
                <code>app_admins</code> owner list yet. If you are the owner, run this once in
                the Supabase SQL Editor, then sign in again:
              </p>
              <pre className="admin-diagnose__sql">
                <code>{ownerSql}</code>
              </pre>
              <button
                type="button"
                className="btn btn-outline btn-sm admin-diagnose__copy"
                onClick={() => void copyOwnerSql()}
              >
                {copiedSql ? (
                  <Check size={14} strokeWidth={2.4} aria-hidden="true" />
                ) : (
                  <Copy size={14} strokeWidth={2.2} aria-hidden="true" />
                )}
                {copiedSql ? 'Copied' : 'Copy SQL'}
              </button>
            </>
          ) : (
            <p className="admin-diagnose__text">
              Visits are tracked in Supabase. Only accounts listed in the{' '}
              <code>app_admins</code> table can open this portal.
            </p>
          )
        ) : (
          <>
            <p className="admin-diagnose__text">
              This build is using browser storage, not Supabase. The admin portal can only see
              visits recorded in this browser, and your Supabase owner account can’t unlock it.
              To see everyone who logs in, add <code>VITE_SUPABASE_URL</code> and{' '}
              <code>VITE_SUPABASE_ANON_KEY</code> in Vercel (or <code>.env.local</code>) and
              redeploy.
            </p>
            <p className="admin-diagnose__text">
              Testing locally without Supabase? Set <code>VITE_ADMIN_EMAIL</code> to a local
              account’s email and restart the dev server.
            </p>
          </>
        )}
      </div>
    </section>
  );
}

export function AdminPage() {
  const { user, loading: authLoading } = useAuth();
  const isOwner = Boolean(user?.isAdmin);

  const [overview, setOverview] = useState<AdminUsageOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<VisitorFilter>('all');

  const requestIdRef = useRef(0);

  const loadOverview = useCallback(
    async (kind: 'initial' | 'manual' | 'auto') => {
      if (!isOwner) return;
      const requestId = requestIdRef.current + 1;
      requestIdRef.current = requestId;

      if (kind === 'initial') setLoading(true);
      if (kind === 'manual') setRefreshing(true);

      try {
        const data = await backend.usage.adminOverview();
        if (requestId !== requestIdRef.current) return;
        setOverview(data);
        setError(null);
      } catch (err) {
        if (requestId !== requestIdRef.current) return;
        setError(
          errorMessage(err, 'We couldn’t load usage analytics. Please try again in a moment.'),
        );
      } finally {
        if (requestId === requestIdRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [isOwner],
  );

  useEffect(() => {
    if (authLoading) return undefined;

    // Not the owner: drop anything previously loaded and never call the RPC.
    if (!isOwner) {
      requestIdRef.current += 1;
      setOverview(null);
      setError(null);
      setLoading(false);
      setRefreshing(false);
      return undefined;
    }

    void loadOverview('initial');
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void loadOverview('auto');
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [authLoading, isOwner, loadOverview]);

  const visitors = overview?.visitors ?? [];

  const counts = useMemo(
    () => ({
      all: visitors.length,
      member: visitors.filter((visitor) => visitor.isRegistered).length,
      guest: visitors.filter((visitor) => !visitor.isRegistered).length,
    }),
    [visitors],
  );

  const filteredVisitors = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return visitors.filter((visitor) => {
      if (filter === 'member' && !visitor.isRegistered) return false;
      if (filter === 'guest' && visitor.isRegistered) return false;
      if (!needle) return true;
      const haystack = [
        visitorName(visitor),
        visitorSecondary(visitor),
        visitor.device,
        visitor.visitorId,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [visitors, query, filter]);

  const nowMs = Date.now();
  const totals = overview?.totals;
  const isInitialLoading = loading && !overview;
  const hasFilters = query.trim().length > 0 || filter !== 'all';
  const backTo = user ? '/dashboard' : '/login';

  const clearFilters = () => {
    setQuery('');
    setFilter('all');
  };

  const statCards = totals
    ? [
        {
          label: 'Total visitors',
          value: totals.visitors.toLocaleString('en-IN'),
          note: `${totals.activeToday} active today`,
          icon: Users,
          tone: 'green',
        },
        {
          label: 'Signed-in members',
          value: totals.registeredVisitors.toLocaleString('en-IN'),
          note: `${Math.max(0, totals.visitors - totals.registeredVisitors)} guest${
            totals.visitors - totals.registeredVisitors === 1 ? '' : 's'
          } browsing`,
          icon: UserRound,
          tone: 'blue',
        },
        {
          label: 'Avg. time per visitor',
          value: formatDuration(totals.avgSecondsPerVisitor),
          note: `${totals.sessions.toLocaleString('en-IN')} sessions recorded`,
          icon: Clock3,
          tone: 'amber',
        },
        {
          label: 'Total time tracked',
          value: formatDuration(totals.totalSeconds),
          note: 'Visible tab time only',
          icon: Activity,
          tone: 'purple',
        },
      ]
    : [];

  return (
    <div className="admin-shell">
      <header className="admin-topbar">
        <div className="container admin-topbar__inner">
          <Brand to={backTo} />
          <div className="admin-topbar__right">
            <span className="soft-badge soft-badge--desktop">
              <ShieldCheck size={13} strokeWidth={2.2} aria-hidden="true" />
              Owner-only admin
            </span>
            <ThemeToggle />
            <Link to={backTo} className="btn btn-outline btn-sm">
              <ArrowLeft size={15} strokeWidth={2.2} aria-hidden="true" />
              Open app
            </Link>
          </div>
        </div>
      </header>

      <main className="admin-main container">
        {authLoading ? (
          <section className="load-error card admin-locked" aria-busy="true">
            <span className="icon-tile icon-tile--soft" aria-hidden="true">
              <Loader2 size={22} className="spin" />
            </span>
            <h1>Checking access…</h1>
            <p role="status">Making sure this is the owner account.</p>
          </section>
        ) : !isOwner ? (
          <AdminLocked
            signedInEmail={user?.email ?? null}
            adminCheckError={user?.adminCheckError ?? null}
          />
        ) : (
          <>
            <section className="admin-hero">
              <div className="admin-hero__copy">
                <p className="eyebrow">Owner-only usage admin</p>
                <h1>
                  Who’s using <span>{APP_CONFIG.name}</span>?
                </h1>
                <p className="admin-hero__sub">
                  A private pulse on visits and time spent — just for you, the app owner.
                  See who stopped by and how long they stayed; never what they earn, spend,
                  or save.
                </p>
              </div>

              <div className="admin-live" aria-live="polite">
                <span className="admin-live__now">
                  <span className="live-dot" aria-hidden="true" />
                  {totals
                    ? `${totals.activeNow} active now`
                    : isInitialLoading
                      ? 'Checking who’s online…'
                      : 'Live pulse unavailable'}
                </span>
                <span className="admin-live__updated">
                  {overview
                    ? `Updated ${formatClockTime(overview.generatedAt)} · auto-refreshes every 30s`
                    : 'Refreshes automatically every 30s'}
                </span>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => void loadOverview('manual')}
                  disabled={refreshing || loading}
                >
                  <RefreshCw
                    size={15}
                    strokeWidth={2.2}
                    className={refreshing ? 'spin' : undefined}
                    aria-hidden="true"
                  />
                  {refreshing ? 'Refreshing…' : 'Refresh'}
                </button>
              </div>
            </section>

            {backendMode === 'mock' && (
              <div className="admin-banner" role="note">
                <Info size={17} strokeWidth={2.1} aria-hidden="true" />
                <p>
                  <strong>On this device.</strong> These stats come only from visits
                  recorded in this browser. Connect Supabase to see live usage from every
                  visitor.
                </p>
              </div>
            )}

            {error && overview && (
              <div className="admin-error-banner" role="status">
                <Info size={16} aria-hidden="true" />
                <span>Couldn’t refresh just now — showing the last snapshot.</span>
              </div>
            )}

            {isInitialLoading && (
              <>
                <div className="admin-stats" aria-hidden="true">
                  {[0, 1, 2, 3].map((item) => (
                    <div className="admin-stat card" key={item}>
                      <div className="skeleton skeleton--line skeleton--sm" />
                      <div className="skeleton skeleton--line skeleton--lg" />
                      <div className="skeleton skeleton--line skeleton--xs" />
                    </div>
                  ))}
                </div>
                <div className="card usage-card" aria-hidden="true">
                  <div className="skeleton skeleton--line skeleton--md" />
                  <div className="skeleton skeleton--line skeleton--row" />
                  <div className="skeleton skeleton--line skeleton--row" />
                  <div className="skeleton skeleton--line skeleton--row" />
                  <div className="skeleton skeleton--line skeleton--row" />
                </div>
                <span className="sr-only" role="status">
                  Loading usage analytics…
                </span>
              </>
            )}

            {!isInitialLoading && !overview && error && (
              <section className="load-error card" role="alert">
                <span className="icon-tile icon-tile--red" aria-hidden="true">
                  <Info size={22} strokeWidth={2} />
                </span>
                <h2>Usage analytics aren’t available right now.</h2>
                <p>{error}</p>
                <p className="load-error__hint">
                  If you just connected Supabase, make sure the SQL migration from{' '}
                  <code>supabase/migrations</code> has been run in the SQL editor and your
                  account is listed in <code>app_admins</code>.
                </p>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void loadOverview('initial')}
                >
                  <RefreshCw size={16} strokeWidth={2.2} aria-hidden="true" />
                  Try again
                </button>
              </section>
            )}

            {overview && totals && (
              <>
                <section className="admin-stats" aria-label="Usage summary">
                  {statCards.map((card, index) => {
                    const Icon = card.icon;
                    return (
                      <article
                        className="admin-stat card reveal"
                        key={card.label}
                        style={{ animationDelay: `${index * 60}ms` }}
                      >
                        <div className="admin-stat__top">
                          <span className="admin-stat__label">{card.label}</span>
                          <span
                            className={`icon-tile icon-tile--${card.tone}`}
                            aria-hidden="true"
                          >
                            <Icon size={18} strokeWidth={2.1} />
                          </span>
                        </div>
                        <p className="admin-stat__value">{card.value}</p>
                        <p className="admin-stat__note">{card.note}</p>
                      </article>
                    );
                  })}
                </section>

                <section
                  className="card usage-card reveal reveal-delay-1"
                  aria-labelledby="usage-title"
                >
                  <div className="usage-card__head">
                    <div>
                      <p className="eyebrow">Visitors</p>
                      <h2 id="usage-title">Everyone who stopped by</h2>
                      <p className="card-sub">
                        Latest activity first. This list is visible only to you as the owner.
                      </p>
                    </div>
                    <span className="count-pill">
                      {filteredVisitors.length} of {visitors.length}
                    </span>
                  </div>

                  <div className="admin-tools">
                    <div className="search-field">
                      <Search size={17} strokeWidth={2} aria-hidden="true" />
                      <input
                        type="search"
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder="Search name, email, device…"
                        aria-label="Search visitors"
                      />
                      {query && (
                        <button
                          type="button"
                          className="search-field__clear"
                          onClick={() => setQuery('')}
                          aria-label="Clear visitor search"
                        >
                          <X size={15} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                    <div
                      className="segmented"
                      role="group"
                      aria-label="Filter visitors by type"
                    >
                      {FILTER_LABELS.map((option) => (
                        <button
                          key={option.value}
                          type="button"
                          className={`segmented__btn${filter === option.value ? ' is-active' : ''}`}
                          aria-pressed={filter === option.value}
                          onClick={() => setFilter(option.value)}
                        >
                          {option.label}{' '}
                          <span className="segmented__count">{counts[option.value]}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {visitors.length === 0 ? (
                    <div className="txn-empty">
                      <span className="icon-tile icon-tile--soft" aria-hidden="true">
                        <Users size={22} strokeWidth={2} />
                      </span>
                      <h3>No visits recorded yet</h3>
                      <p>
                        Open the app in a tab, spend a few seconds there, then refresh this
                        page.
                      </p>
                    </div>
                  ) : filteredVisitors.length === 0 ? (
                    <div className="txn-empty txn-empty--small">
                      <span className="icon-tile icon-tile--soft" aria-hidden="true">
                        <Search size={20} strokeWidth={2} />
                      </span>
                      <h3>No visitors match that</h3>
                      <p>Try a shorter search or switch the filter back to everyone.</p>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={clearFilters}
                      >
                        Clear search &amp; filters
                      </button>
                    </div>
                  ) : (
                    <div className="usage-table-wrap">
                      <table className="usage-table">
                        <thead>
                          <tr>
                            <th scope="col">Visitor</th>
                            <th scope="col">Type</th>
                            <th scope="col">Visits</th>
                            <th scope="col">Time spent</th>
                            <th scope="col">Last active</th>
                            <th scope="col">Device</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredVisitors.map((visitor) => {
                            const name = visitorName(visitor);
                            const DeviceIcon = isMobileDeviceLabel(visitor.device)
                              ? Smartphone
                              : Monitor;
                            const avgPerVisit = Math.round(
                              visitor.totalSeconds / Math.max(1, visitor.sessionCount),
                            );

                            return (
                              <tr key={visitor.visitorId}>
                                <td data-label="Visitor">
                                  <div className="visitor-cell">
                                    <span
                                      className={`admin-avatar${visitor.isRegistered ? '' : ' admin-avatar--guest'}`}
                                      aria-hidden="true"
                                    >
                                      {visitor.isRegistered ? (
                                        initials(name)
                                      ) : (
                                        <UserRound size={17} strokeWidth={2} />
                                      )}
                                    </span>
                                    <div className="visitor-cell__text">
                                      <strong>{name}</strong>
                                      <span>{visitorSecondary(visitor)}</span>
                                    </div>
                                  </div>
                                </td>
                                <td data-label="Type">
                                  <span
                                    className={`admin-badge${visitor.isRegistered ? ' admin-badge--member' : ' admin-badge--guest'}`}
                                  >
                                    {visitor.isRegistered ? 'Member' : 'Guest'}
                                  </span>
                                </td>
                                <td data-label="Visits">
                                  <span className="admin-cell-strong">
                                    {visitor.sessionCount}
                                  </span>
                                </td>
                                <td data-label="Time spent">
                                  <span className="admin-cell-strong">
                                    {formatDuration(visitor.totalSeconds)}
                                  </span>
                                  <span className="admin-cell-sub">
                                    ~{formatDuration(avgPerVisit)} per visit
                                  </span>
                                </td>
                                <td data-label="Last active">
                                  <span
                                    className="admin-cell-strong"
                                    title={formatFullTimestamp(visitor.lastSeenAt)}
                                  >
                                    {formatRelativeTime(visitor.lastSeenAt, nowMs)}
                                  </span>
                                  <span className="admin-cell-sub">
                                    First seen {formatShortDate(visitor.firstSeenAt)}
                                  </span>
                                </td>
                                <td data-label="Device">
                                  <span className="device-cell">
                                    <DeviceIcon
                                      size={15}
                                      strokeWidth={2}
                                      aria-hidden="true"
                                    />
                                    {visitor.device}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {hasFilters && visitors.length > 0 && (
                    <p className="usage-card__foot">
                      Showing {filteredVisitors.length} of {visitors.length} visitors.{' '}
                      <button
                        type="button"
                        className="auth-inline-link"
                        onClick={clearFilters}
                      >
                        Clear search &amp; filters
                      </button>
                    </p>
                  )}
                </section>
              </>
            )}
          </>
        )}

        <section
          className="privacy-note"
          aria-label="What this admin portal does and does not show"
        >
          <span className="privacy-note__icon" aria-hidden="true">
            <ShieldCheck size={20} strokeWidth={2} />
          </span>
          <div>
            <strong>What you see here</strong>
            <p>
              Visit count, time spent, last active, device type, and the member’s name and
              email — visible to the app owner only.
              <strong> What never appears here:</strong> transactions, amounts, categories,
              notes, or passwords. This portal never queries the transactions table.
            </p>
          </div>
        </section>

        <footer className="site-footer">
          <p>
            © {new Date().getFullYear()} {APP_CONFIG.name} · Owner-only usage admin
          </p>
          <div className="site-footer__links">
            <Link to={backTo}>
              <ArrowLeft size={13} strokeWidth={2.2} aria-hidden="true" />
              Back to {APP_CONFIG.name}
            </Link>
          </div>
        </footer>
      </main>
    </div>
  );
}
