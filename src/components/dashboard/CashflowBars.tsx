import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import { EXPENSE_COLOR, INCOME_COLOR } from '../../config/app';
import { useTheme } from '../../context/ThemeContext';
import type { CashflowPoint } from '../../lib/analytics';
import { formatCompactCurrency, formatCurrency } from '../../lib/format';
import type { CurrencyCode } from '../../types';

/** Recharts draws on SVG, so its axis/grid colors can't use CSS variables directly. */
const CHART_PALETTE = {
  light: {
    grid: '#ECE7DB',
    tick: '#7B827B',
    tickMuted: '#8B918A',
    cursor: 'rgba(18, 63, 51, 0.045)',
  },
  dark: {
    grid: 'rgba(255, 255, 255, 0.08)',
    tick: '#A7B8AE',
    tickMuted: '#8FA399',
    cursor: 'rgba(255, 255, 255, 0.055)',
  },
} as const;

interface CashflowBarsProps {
  data: CashflowPoint[];
  currency: CurrencyCode;
}

interface CashflowTooltipProps {
  active?: boolean;
  label?: string | number;
  payload?: ReadonlyArray<{ dataKey?: string | number; value?: number | string }>;
  currency: CurrencyCode;
}

function CashflowTooltip({ active, label, payload, currency }: CashflowTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;

  const incomeEntry = payload.find((entry) => entry.dataKey === 'income');
  const expenseEntry = payload.find((entry) => entry.dataKey === 'expense');
  const income = Number(incomeEntry?.value ?? 0);
  const expense = Number(expenseEntry?.value ?? 0);
  const net = income - expense;

  return (
    <div className="chart-tooltip chart-tooltip--wide">
      <p className="chart-tooltip__title">{label}</p>
      <div className="chart-tooltip__row">
        <span>
          <i className="dot dot--green" aria-hidden="true" />
          Income
        </span>
        <strong>{formatCurrency(income, currency)}</strong>
      </div>
      <div className="chart-tooltip__row">
        <span>
          <i className="dot dot--amber" aria-hidden="true" />
          Expenses
        </span>
        <strong>{formatCurrency(expense, currency)}</strong>
      </div>
      <div className="chart-tooltip__divider" />
      <div className="chart-tooltip__row chart-tooltip__row--net">
        <span>Net</span>
        <strong className={net < 0 ? 'is-negative' : undefined}>
          {formatCurrency(net, currency)}
        </strong>
      </div>
    </div>
  );
}

export function CashflowBars({ data, currency }: CashflowBarsProps) {
  const { theme } = useTheme();
  const palette = CHART_PALETTE[theme];
  const hasData = data.some((point) => point.income > 0 || point.expense > 0);

  return (
    <section className="card chart-card reveal reveal-delay-2" aria-labelledby="bars-title">
      <header className="card-head card-head--row">
        <div>
          <p className="eyebrow">Cash flow</p>
          <h2 id="bars-title">Income vs expenses</h2>
          <p className="card-sub">How the last six months compare.</p>
        </div>
        <div className="chart-legend" aria-label="Chart legend">
          <span>
            <i className="dot dot--green" aria-hidden="true" />
            Income
          </span>
          <span>
            <i className="dot dot--amber" aria-hidden="true" />
            Expenses
          </span>
        </div>
      </header>

      {!hasData ? (
        <div className="chart-empty">
          <span className="icon-tile icon-tile--soft" aria-hidden="true">
            <BarChart3 size={22} strokeWidth={1.9} />
          </span>
          <h3>Your six-month story starts here</h3>
          <p>Log income and expenses to watch the bars grow month by month.</p>
        </div>
      ) : (
        <div className="bars-chart">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
              margin={{ top: 10, right: 4, left: -12, bottom: 0 }}
              barGap={5}
              barCategoryGap="28%"
            >
              <CartesianGrid vertical={false} stroke={palette.grid} strokeDasharray="4 6" />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                tick={{ fill: palette.tick, fontSize: 12, fontWeight: 500 }}
                dy={10}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={58}
                tick={{ fill: palette.tickMuted, fontSize: 11.5 }}
                tickFormatter={(value) => formatCompactCurrency(Number(value), currency)}
              />
              <Tooltip
                cursor={{ fill: palette.cursor, radius: 10 }}
                content={(props) => (
                  <CashflowTooltip
                    active={props.active}
                    label={props.label}
                    payload={props.payload as CashflowTooltipProps['payload']}
                    currency={currency}
                  />
                )}
              />
              <Bar
                dataKey="income"
                name="Income"
                fill={INCOME_COLOR}
                radius={[7, 7, 2, 2]}
                maxBarSize={22}
              />
              <Bar
                dataKey="expense"
                name="Expenses"
                fill={EXPENSE_COLOR}
                radius={[7, 7, 2, 2]}
                maxBarSize={22}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
