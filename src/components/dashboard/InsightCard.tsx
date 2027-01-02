import { ArrowUpRight, Lightbulb, Sparkles } from 'lucide-react';
import { CATEGORY_MAP } from '../../config/app';
import type { MonthlyInsights } from '../../lib/analytics';
import { formatCurrency } from '../../lib/format';
import type { CurrencyCode } from '../../types';
import { CategoryGlyph } from '../CategoryGlyph';

interface InsightCardProps {
  insights: MonthlyInsights;
  currency: CurrencyCode;
}

export function InsightCard({ insights, currency }: InsightCardProps) {
  const {
    monthLabel,
    hasActivity,
    monthIncome,
    monthExpense,
    savingsRate,
    topCategory,
    biggestExpense,
    tip,
  } = insights;

  const isNegative = savingsRate !== null && savingsRate < 0;
  const meterWidth =
    savingsRate === null ? 100 : isNegative ? 100 : Math.max(0, Math.min(100, savingsRate));
  const topMeta = topCategory ? CATEGORY_MAP[topCategory.category] : null;

  return (
    <aside className="card insight-card reveal reveal-delay-1" id="insights" aria-labelledby="insight-title">
      <div className="insight-card__head">
        <div>
          <p className="eyebrow">Money pulse</p>
          <h2 id="insight-title">Your {monthLabel} in focus</h2>
        </div>
        <span className="icon-tile icon-tile--amber" aria-hidden="true">
          <Sparkles size={18} strokeWidth={2.1} />
        </span>
      </div>

      {!hasActivity ? (
        <div className="insight-empty">
          <span className="icon-tile icon-tile--soft" aria-hidden="true">
            <Lightbulb size={20} strokeWidth={2} />
          </span>
          <h3>A fresh month, a clean slate.</h3>
          <p>{tip}</p>
        </div>
      ) : (
        <>
          <div className="insight-rate">
            <div className="insight-rate__row">
              <div>
                <span className="insight-rate__label">
                  {savingsRate === null ? 'Spent this month' : 'Savings rate'}
                </span>
                <strong
                  className={`insight-rate__value${isNegative ? ' is-negative' : ''}`}
                >
                  {savingsRate === null
                    ? formatCurrency(monthExpense, currency)
                    : `${Math.round(savingsRate)}%`}
                </strong>
              </div>
              {savingsRate !== null && !isNegative && (
                <span className="insight-rate__badge">
                  {savingsRate >= 30 ? 'Great pace' : savingsRate >= 10 ? 'On track' : 'Keep an eye'}
                </span>
              )}
              {isNegative && <span className="insight-rate__badge is-negative">Overspent</span>}
            </div>

            <div
              className={`insight-meter${isNegative ? ' is-negative' : ''}`}
              role="progressbar"
              aria-label="This month's savings rate"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(Math.max(0, Math.min(100, savingsRate ?? 0)))}
            >
              <span style={{ width: `${meterWidth}%` }} />
            </div>

            <div className="insight-rate__split">
              <span>
                <i className="dot dot--green" aria-hidden="true" />
                In {formatCurrency(monthIncome, currency)}
              </span>
              <span>
                <i className="dot dot--amber" aria-hidden="true" />
                Out {formatCurrency(monthExpense, currency)}
              </span>
            </div>
          </div>

          <div className="insight-facts">
            {topCategory && topMeta && (
              <div className="insight-fact">
                <span
                  className="category-badge"
                  style={{
                    backgroundColor: `var(--cat-${topCategory.category}-tint)`,
                    color: `var(--cat-${topCategory.category}-ink)`,
                  }}
                  aria-hidden="true"
                >
                  <CategoryGlyph category={topCategory.category} size={16} />
                </span>
                <div className="insight-fact__copy">
                  <span>Top category</span>
                  <strong>{topCategory.label}</strong>
                </div>
                <div className="insight-fact__value">
                  <strong>{formatCurrency(topCategory.value, currency)}</strong>
                  <span>{Math.round(topCategory.share)}% of spend</span>
                </div>
              </div>
            )}

            {biggestExpense && (
              <div className="insight-fact">
                <span className="category-badge category-badge--neutral" aria-hidden="true">
                  <ArrowUpRight size={16} strokeWidth={2.2} />
                </span>
                <div className="insight-fact__copy">
                  <span>Biggest expense</span>
                  <strong>{biggestExpense.title}</strong>
                </div>
                <div className="insight-fact__value">
                  <strong>{formatCurrency(biggestExpense.value, currency)}</strong>
                </div>
              </div>
            )}
          </div>

          <div className="insight-tip">
            <span className="insight-tip__icon" aria-hidden="true">
              <Lightbulb size={15} strokeWidth={2.1} />
            </span>
            <p>{tip}</p>
          </div>
        </>
      )}
    </aside>
  );
}
