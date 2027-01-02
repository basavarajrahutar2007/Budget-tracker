import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowUpRight, LockKeyhole, RefreshCw } from 'lucide-react';
import { AddTransactionModal } from '../components/dashboard/AddTransactionModal';
import { BalanceCards } from '../components/dashboard/BalanceCards';
import { CashflowBars } from '../components/dashboard/CashflowBars';
import { DashboardSkeleton } from '../components/dashboard/DashboardSkeleton';
import { InsightCard } from '../components/dashboard/InsightCard';
import { SpendingDonut } from '../components/dashboard/SpendingDonut';
import { TransactionList } from '../components/dashboard/TransactionList';
import { TopNav } from '../components/layout/TopNav';
import { APP_CONFIG } from '../config/app';
import { useAuth } from '../context/AuthContext';
import { useFinance } from '../hooks/useFinance';
import {
  computeCategorySpending,
  computeMonthlyCashflow,
  computeMonthlyInsights,
  computeSummary,
} from '../lib/analytics';
import { firstName, formatGreetingDate, getGreeting } from '../lib/format';

export function DashboardPage() {
  const { user, mode } = useAuth();
  const finance = useFinance();
  const [addOpen, setAddOpen] = useState(false);

  const {
    transactions,
    loading,
    loadError,
    reload,
    displayCurrency,
    changeCurrency,
    addTransaction,
    deleteTransaction,
  } = finance;

  const today = new Date();

  const summary = useMemo(
    () => computeSummary(transactions, displayCurrency, today),
    [transactions, displayCurrency],
  );
  const categorySpending = useMemo(
    () => computeCategorySpending(transactions, displayCurrency),
    [transactions, displayCurrency],
  );
  const cashflow = useMemo(
    () => computeMonthlyCashflow(transactions, displayCurrency, 6, today),
    [transactions, displayCurrency],
  );
  const insights = useMemo(
    () => computeMonthlyInsights(transactions, displayCurrency, today),
    [transactions, displayCurrency],
  );

  const greetingName = user ? firstName(user.fullName) : 'there';
  const isReady = !loading && !loadError;

  const welcomeCopy =
    transactions.length === 0
      ? 'Welcome to your clean slate. Add your first transaction to bring this dashboard to life.'
      : `You’ve logged ${transactions.length} ${
          transactions.length === 1 ? 'transaction' : 'transactions'
        } so far. Here’s the shape of your money right now.`;

  return (
    <div className="app-shell">
      <TopNav
        displayCurrency={displayCurrency}
        onCurrencyChange={(currency) => {
          void changeCurrency(currency);
        }}
        onAddTransaction={() => {
          if (isReady) setAddOpen(true);
        }}
      />

      <main className="dashboard container" id="overview">
        {loading && <DashboardSkeleton />}

        {!loading && loadError && (
          <section className="load-error card" role="alert">
            <span className="icon-tile icon-tile--red" aria-hidden="true">
              <AlertCircle size={22} strokeWidth={2} />
            </span>
            <h1>We couldn’t load your dashboard.</h1>
            <p>{loadError}</p>
            <button type="button" className="btn btn-primary" onClick={reload}>
              <RefreshCw size={16} strokeWidth={2.2} aria-hidden="true" />
              Try again
            </button>
          </section>
        )}

        {isReady && (
          <>
            <header className="welcome reveal">
              <div className="welcome__copy">
                <p className="welcome__date">
                  {formatGreetingDate(today)}
                  <span className="welcome__sep" aria-hidden="true">
                    ·
                  </span>
                  {APP_CONFIG.tagline}
                </p>
                <h1 className="welcome__title">
                  {getGreeting(today)}, <span className="welcome__name">{greetingName}</span>
                  <span className="welcome__dot" aria-hidden="true">
                    .
                  </span>
                </h1>
                <p className="welcome__sub">{welcomeCopy}</p>
              </div>

              <div className="welcome__badges">
                <span className="soft-badge">
                  <LockKeyhole size={13} strokeWidth={2.2} aria-hidden="true" />
                  Private to you
                </span>
                <span className={`soft-badge soft-badge--mode${mode === 'supabase' ? ' is-live' : ''}`}>
                  <span className="soft-badge__dot" aria-hidden="true" />
                  {mode === 'mock' ? 'Local · saved on this device' : 'Live · synced to Supabase'}
                </span>
              </div>
            </header>

            <BalanceCards summary={summary} currency={displayCurrency} />

            <section className="analytics-grid" id="analytics" aria-label="Spending analytics">
              <SpendingDonut
                data={categorySpending}
                totalExpense={summary.totalExpense}
                currency={displayCurrency}
              />
              <CashflowBars data={cashflow} currency={displayCurrency} />
            </section>

            <section className="bottom-grid" aria-label="Transactions and monthly insights">
              <TransactionList
                transactions={transactions}
                currency={displayCurrency}
                onDelete={deleteTransaction}
                onAdd={() => setAddOpen(true)}
              />
              <InsightCard insights={insights} currency={displayCurrency} />
            </section>
          </>
        )}

        <footer className="site-footer">
          <p>
            © {today.getFullYear()} {APP_CONFIG.name} · Built for students &amp; young
            professionals.
          </p>
          <div className="site-footer__links">
            <span>
              <LockKeyhole size={13} strokeWidth={2.1} aria-hidden="true" />
              Your data stays yours
            </span>
            {user?.isAdmin && (
              <Link to="/admin" target="_blank" rel="noreferrer">
                Usage admin <ArrowUpRight size={13} aria-hidden="true" />
              </Link>
            )}
          </div>
        </footer>
      </main>

      <AddTransactionModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onSubmit={addTransaction}
        defaultCurrency={displayCurrency}
      />
    </div>
  );
}
