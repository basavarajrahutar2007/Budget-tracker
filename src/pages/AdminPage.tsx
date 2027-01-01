import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  Clock3,
  Info,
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
import { APP_CONFIG } from '../config/app';
import { backend, backendMode } from '../lib/data';
import { isMobileDeviceLabel } from '../lib/device';
import {
  errorMessage,
  formatDuration,
  formatRelativeTime,
  initials,
} from '../lib/format';
import type { AdminUsageOverview, AdminVisitor } from '../types';

type VisitorFilter = 'all' | 'member' | 'guest';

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
  if (visitor.isRegistered) return visitor.maskedEmail ?? 'Signed-in member';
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

export function AdminPage() {
  const [overview, setOverview] = useState<AdminUsageOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<VisitorFilter>('all');

  const requestIdRef = useRef(0);

  const loadOverview = useCallback(async (kind: 'initial' | 'manual' | 'auto') => {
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
  }, []);

  useEffect(() => {
    void loadOverview('initial');
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void loadOverview('auto');
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [loadOverview]);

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
          <Brand to="/login" />
          <div className="admin-topbar__right">
            <span className="soft-badge soft-badge--desktop">
              <ShieldCheck size={13} strokeWidth={2.2} aria-hidden="true" />
              Privacy-first admin
            </span>
            <Link to="/login" className="btn btn-outline btn-sm">
              <ArrowLeft size={15} strokeWidth={2.2} aria-hidden="true" />
              Open app
            </Link>
          </div>
        </div>
      </header>

      <main className="admin-main container">
        <section className="admin-hero">
          <div className="admin-hero__copy">
            <p className="eyebrow">Usage admin · no login needed</p>
            <h1>
              Who’s using <span>{APP_CONFIG.name}</span>?
            </h1>
            <p className="admin-hero__sub">
              A simple pulse on visits and time spent. You’ll see who stopped by and how
              long they stayed — never what they earn, spend, or save.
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
              <strong>On this device.</strong> These stats come only from visits recorded in
              this browser. Connect Supabase to see live usage from every visitor.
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
              <code>supabase/migrations</code> has been run in the SQL editor.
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
                      <span className={`icon-tile icon-tile--${card.tone}`} aria-hidden="true">
                        <Icon size={18} strokeWidth={2.1} />
                      </span>
                    </div>
                    <p className="admin-stat__value">{card.value}</p>
                    <p className="admin-stat__note">{card.note}</p>
                  </article>
                );
              })}
            </section>

            <section className="card usage-card reveal reveal-delay-1" aria-labelledby="usage-title">
              <div className="usage-card__head">
                <div>
                  <p className="eyebrow">Visitors</p>
                  <h2 id="usage-title">Everyone who stopped by</h2>
                  <p className="card-sub">Latest activity first. Identity is masked on purpose.</p>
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
                <div className="segmented" role="group" aria-label="Filter visitors by type">
                  {FILTER_LABELS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      className={`segmented__btn${filter === option.value ? ' is-active' : ''}`}
                      aria-pressed={filter === option.value}
                      onClick={() => setFilter(option.value)}
                    >
                      {option.label} <span className="segmented__count">{counts[option.value]}</span>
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
                  <p>Open the app in a tab, spend a few seconds there, then refresh this page.</p>
                </div>
              ) : filteredVisitors.length === 0 ? (
                <div className="txn-empty txn-empty--small">
                  <span className="icon-tile icon-tile--soft" aria-hidden="true">
                    <Search size={20} strokeWidth={2} />
                  </span>
                  <h3>No visitors match that</h3>
                  <p>Try a shorter search or switch the filter back to everyone.</p>
                  <button type="button" className="btn btn-outline btn-sm" onClick={clearFilters}>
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
                              <span className="admin-cell-strong">{visitor.sessionCount}</span>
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
                                <DeviceIcon size={15} strokeWidth={2} aria-hidden="true" />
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
                  <button type="button" className="auth-inline-link" onClick={clearFilters}>
                    Clear search &amp; filters
                  </button>
                </p>
              )}
            </section>
          </>
        )}

        <section className="privacy-note" aria-label="What this admin portal does and does not show">
          <span className="privacy-note__icon" aria-hidden="true">
            <ShieldCheck size={20} strokeWidth={2} />
          </span>
          <div>
            <strong>What you see here</strong>
            <p>
              Visit count, time spent, last active, device type, and a masked identity.
              <strong> What never appears here:</strong> transactions, amounts, categories,
              notes, passwords, or full email addresses. This portal never queries the
              transactions table.
            </p>
          </div>
        </section>

        <footer className="site-footer">
          <p>
            © {new Date().getFullYear()} {APP_CONFIG.name} · Usage admin
          </p>
          <div className="site-footer__links">
            <Link to="/login">
              <ArrowLeft size={13} strokeWidth={2.2} aria-hidden="true" />
              Back to {APP_CONFIG.name}
            </Link>
          </div>
        </footer>
      </main>
    </div>
  );
}
