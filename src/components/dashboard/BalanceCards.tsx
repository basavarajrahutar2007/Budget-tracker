import { ArrowDownLeft, ArrowUpRight, PiggyBank, Wallet } from 'lucide-react';
import type { FinanceSummary } from '../../lib/analytics';
import { formatCurrency } from '../../lib/format';
import type { CurrencyCode } from '../../types';

interface BalanceCardsProps {
  summary: FinanceSummary;
  currency: CurrencyCode;
}

function pluralize(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function BalanceCards({ summary, currency }: BalanceCardsProps) {
  const savedShare =
    summary.savingsRate === null ? 0 : Math.max(0, Math.min(100, summary.savingsRate));
  const balanceLabel =
    summary.savingsRate === null
      ? 'Add income to see your savings rate'
      : summary.savingsRate < 0
        ? 'Spending is above income'
        : `Saved ${Math.round(summary.savingsRate)}% of income`;

  return (
    <section className="stats-grid" aria-label="Balance overview">
      <article className="balance-card reveal" aria-labelledby="balance-label">
        <div className="balance-card__rings" aria-hidden="true" />
        <div className="balance-card__top">
          <span className="balance-card__label" id="balance-label">
            <Wallet size={16} strokeWidth={2.1} aria-hidden="true" />
            Total balance
          </span>
          <span className="balance-card__live">
            <span className="balance-card__live-dot" aria-hidden="true" />
            Live
          </span>
        </div>

        <p className="balance-card__amount">{formatCurrency(summary.balance, currency)}</p>

        <div className="balance-card__footer">
          <div className="balance-card__saved">
            <PiggyBank size={15} strokeWidth={2.1} aria-hidden="true" />
            <span>{balanceLabel}</span>
          </div>
          <div
            className="balance-meter balance-meter--dark"
            role="progressbar"
            aria-label="Share of income saved"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(savedShare)}
          >
            <span style={{ width: `${savedShare}%` }} />
          </div>
        </div>
      </article>

      <article className="stat-card stat-card--income reveal reveal-delay-1" aria-labelledby="income-label">
        <div className="stat-card__top">
          <span className="stat-card__label" id="income-label">
            Total income
          </span>
          <span className="icon-tile icon-tile--green" aria-hidden="true">
            <ArrowDownLeft size={19} strokeWidth={2.3} />
          </span>
        </div>
        <p className="stat-card__amount">{formatCurrency(summary.totalIncome, currency)}</p>
        <div className="stat-card__footer">
          <span>{pluralize(summary.incomeCount, 'credit', 'credits')}</span>
          <span className="stat-card__month stat-card__month--green">
            +{formatCurrency(summary.monthIncome, currency)} this month
          </span>
        </div>
      </article>

      <article className="stat-card stat-card--expense reveal reveal-delay-2" aria-labelledby="expense-label">
        <div className="stat-card__top">
          <span className="stat-card__label" id="expense-label">
            Total expense
          </span>
          <span className="icon-tile icon-tile--amber" aria-hidden="true">
            <ArrowUpRight size={19} strokeWidth={2.3} />
          </span>
        </div>
        <p className="stat-card__amount">{formatCurrency(summary.totalExpense, currency)}</p>
        <div className="stat-card__footer">
          <span>{pluralize(summary.expenseCount, 'debit', 'debits')}</span>
          <span className="stat-card__month stat-card__month--amber">
            {formatCurrency(summary.monthExpense, currency)} this month
          </span>
        </div>
      </article>
    </section>
  );
}
