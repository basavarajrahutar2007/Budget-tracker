import { Cell, Pie, PieChart as RechartsPieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { PieChart } from 'lucide-react';
import type { CategorySpending } from '../../lib/analytics';
import { formatCompactCurrency, formatCurrency } from '../../lib/format';
import type { CurrencyCode } from '../../types';

interface SpendingDonutProps {
  data: CategorySpending[];
  totalExpense: number;
  currency: CurrencyCode;
}

interface DonutTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: CategorySpending }>;
  currency: CurrencyCode;
}

function DonutTooltip({ active, payload, currency }: DonutTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip__head">
        <span className="dot" style={{ backgroundColor: item.color }} aria-hidden="true" />
        <span>{item.label}</span>
      </div>
      <div className="chart-tooltip__value">{formatCurrency(item.value, currency)}</div>
      <div className="chart-tooltip__meta">
        {item.percentage.toFixed(1)}% of spending · {item.count}{' '}
        {item.count === 1 ? 'entry' : 'entries'}
      </div>
    </div>
  );
}

export function SpendingDonut({ data, totalExpense, currency }: SpendingDonutProps) {
  const hasData = data.length > 0;

  return (
    <section className="card chart-card reveal reveal-delay-1" aria-labelledby="donut-title">
      <header className="card-head">
        <div>
          <p className="eyebrow">Where it goes</p>
          <h2 id="donut-title">Spending by category</h2>
          <p className="card-sub">All-time expenses, grouped by category.</p>
        </div>
        {hasData && <span className="card-head__hint">Hover to explore</span>}
      </header>

      {!hasData ? (
        <div className="chart-empty">
          <span className="icon-tile icon-tile--soft" aria-hidden="true">
            <PieChart size={22} strokeWidth={1.9} />
          </span>
          <h3>No spending to slice yet</h3>
          <p>Add an expense and its category will appear here as a colourful breakdown.</p>
        </div>
      ) : (
        <div className="donut-layout">
          <div className="donut-wrap">
            <ResponsiveContainer width="100%" height="100%">
              <RechartsPieChart>
                <Pie
                  data={data}
                  dataKey="value"
                  nameKey="label"
                  cx="50%"
                  cy="50%"
                  innerRadius="65%"
                  outerRadius="90%"
                  paddingAngle={data.length > 1 ? 3 : 0}
                  cornerRadius={7}
                  stroke="none"
                  startAngle={90}
                  endAngle={-270}
                >
                  {data.map((entry) => (
                    <Cell key={entry.category} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  content={(props) => (
                    <DonutTooltip
                      active={props.active}
                      payload={props.payload as DonutTooltipProps['payload']}
                      currency={currency}
                    />
                  )}
                />
              </RechartsPieChart>
            </ResponsiveContainer>
            <div className="donut-center" aria-hidden="true">
              <span>Total spent</span>
              <strong title={formatCurrency(totalExpense, currency)}>
                {formatCompactCurrency(totalExpense, currency)}
              </strong>
            </div>
          </div>

          <ul className="donut-legend" aria-label="Spending by category breakdown">
            {data.map((item) => (
              <li key={item.category} className="donut-legend__item">
                <span
                  className="donut-legend__dot"
                  style={{ backgroundColor: item.color }}
                  aria-hidden="true"
                />
                <span className="donut-legend__label">{item.label}</span>
                <span className="donut-legend__pct">
                  {item.percentage >= 10
                    ? `${Math.round(item.percentage)}%`
                    : `${item.percentage.toFixed(1)}%`}
                </span>
                <span className="donut-legend__value">
                  {formatCurrency(item.value, currency)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
