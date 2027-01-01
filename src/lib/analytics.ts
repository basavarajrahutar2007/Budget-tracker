import { CATEGORY_MAP } from '../config/app';
import type {
  CategoryId,
  CurrencyCode,
  Transaction,
} from '../types';
import { convertCurrency, formatCurrency } from './format';

/* ─────────────────────────────────────────────────────────────
   Pure analytics helpers — no React, no backend, easy to test.
   Every function converts each transaction from its own currency
   into the chosen display currency before summing.
   ───────────────────────────────────────────────────────────── */

function monthKeyOf(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function monthLabelOf(date: Date): string {
  return date.toLocaleString('en-IN', { month: 'short' });
}

export interface FinanceSummary {
  totalIncome: number;
  totalExpense: number;
  balance: number;
  incomeCount: number;
  expenseCount: number;
  /** Share of all-time income kept (0–100+), or null when there is no income. */
  savingsRate: number | null;
  monthIncome: number;
  monthExpense: number;
}

export function computeSummary(
  transactions: Transaction[],
  displayCurrency: CurrencyCode,
  now: Date = new Date(),
): FinanceSummary {
  let totalIncome = 0;
  let totalExpense = 0;
  let incomeCount = 0;
  let expenseCount = 0;
  let monthIncome = 0;
  let monthExpense = 0;
  const currentMonth = monthKeyOf(now);

  for (const transaction of transactions) {
    const value = convertCurrency(transaction.amount, transaction.currency, displayCurrency);
    if (transaction.type === 'income') {
      totalIncome += value;
      incomeCount += 1;
      if (transaction.occurredOn.slice(0, 7) === currentMonth) monthIncome += value;
    } else {
      totalExpense += value;
      expenseCount += 1;
      if (transaction.occurredOn.slice(0, 7) === currentMonth) monthExpense += value;
    }
  }

  const balance = totalIncome - totalExpense;
  const savingsRate =
    totalIncome > 0 ? ((totalIncome - totalExpense) / totalIncome) * 100 : null;

  return {
    totalIncome,
    totalExpense,
    balance,
    incomeCount,
    expenseCount,
    savingsRate,
    monthIncome,
    monthExpense,
  };
}

export interface CategorySpending {
  category: CategoryId;
  label: string;
  color: string;
  value: number;
  count: number;
  percentage: number;
}

/** All-time spending grouped by category, largest first. */
export function computeCategorySpending(
  transactions: Transaction[],
  displayCurrency: CurrencyCode,
): CategorySpending[] {
  const buckets = new Map<CategoryId, { value: number; count: number }>();

  for (const transaction of transactions) {
    if (transaction.type !== 'expense') continue;
    const value = convertCurrency(transaction.amount, transaction.currency, displayCurrency);
    const bucket = buckets.get(transaction.category) ?? { value: 0, count: 0 };
    bucket.value += value;
    bucket.count += 1;
    buckets.set(transaction.category, bucket);
  }

  const total = Array.from(buckets.values()).reduce((sum, bucket) => sum + bucket.value, 0);
  if (total <= 0) return [];

  return Array.from(buckets.entries())
    .map(([category, bucket]) => {
      const meta = CATEGORY_MAP[category];
      return {
        category,
        label: meta?.label ?? 'Other',
        color: meta?.color ?? '#8B78D4',
        value: bucket.value,
        count: bucket.count,
        percentage: (bucket.value / total) * 100,
      };
    })
    .filter((entry) => entry.value > 0)
    .sort((a, b) => b.value - a.value);
}

export interface CashflowPoint {
  key: string;
  label: string;
  income: number;
  expense: number;
}

/** Income vs expenses for the last `months` calendar months, oldest first. */
export function computeMonthlyCashflow(
  transactions: Transaction[],
  displayCurrency: CurrencyCode,
  months = 6,
  now: Date = new Date(),
): CashflowPoint[] {
  const buckets: CashflowPoint[] = [];
  const byKey = new Map<string, CashflowPoint>();

  for (let index = months - 1; index >= 0; index -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - index, 1);
    const key = monthKeyOf(date);
    const point: CashflowPoint = {
      key,
      label: monthLabelOf(date),
      income: 0,
      expense: 0,
    };
    buckets.push(point);
    byKey.set(key, point);
  }

  for (const transaction of transactions) {
    const bucket = byKey.get(transaction.occurredOn.slice(0, 7));
    if (!bucket) continue;
    const value = convertCurrency(transaction.amount, transaction.currency, displayCurrency);
    if (transaction.type === 'income') bucket.income += value;
    else bucket.expense += value;
  }

  return buckets;
}

export interface TopCategoryInsight {
  category: CategoryId;
  label: string;
  color: string;
  value: number;
  share: number;
}

export interface BiggestExpenseInsight {
  title: string;
  value: number;
  date: string;
}

export interface MonthlyInsights {
  monthLabel: string;
  hasActivity: boolean;
  monthIncome: number;
  monthExpense: number;
  /** (income − expense) / income × 100 for this month; null without income. */
  savingsRate: number | null;
  topCategory: TopCategoryInsight | null;
  biggestExpense: BiggestExpenseInsight | null;
  tip: string;
}

/** This-month pulse for the insight card next to the transaction list. */
export function computeMonthlyInsights(
  transactions: Transaction[],
  displayCurrency: CurrencyCode,
  now: Date = new Date(),
): MonthlyInsights {
  const currentMonth = monthKeyOf(now);
  const monthLabel = now.toLocaleDateString('en-IN', { month: 'long' });

  let monthIncome = 0;
  let monthExpense = 0;
  let biggestExpense: BiggestExpenseInsight | null = null;
  const categoryTotals = new Map<CategoryId, { value: number; count: number }>();

  for (const transaction of transactions) {
    if (transaction.occurredOn.slice(0, 7) !== currentMonth) continue;
    const value = convertCurrency(transaction.amount, transaction.currency, displayCurrency);
    if (transaction.type === 'income') {
      monthIncome += value;
    } else {
      monthExpense += value;
      const bucket = categoryTotals.get(transaction.category) ?? { value: 0, count: 0 };
      bucket.value += value;
      bucket.count += 1;
      categoryTotals.set(transaction.category, bucket);
      if (!biggestExpense || value > biggestExpense.value) {
        biggestExpense = { title: transaction.title, value, date: transaction.occurredOn };
      }
    }
  }

  const hasActivity = monthIncome > 0 || monthExpense > 0;
  const savingsRate =
    monthIncome > 0 ? ((monthIncome - monthExpense) / monthIncome) * 100 : null;

  let topCategory: TopCategoryInsight | null = null;
  if (monthExpense > 0 && categoryTotals.size > 0) {
    const [category, bucket] = Array.from(categoryTotals.entries()).sort(
      (a, b) => b[1].value - a[1].value,
    )[0];
    const meta = CATEGORY_MAP[category];
    topCategory = {
      category,
      label: meta?.label ?? 'Other',
      color: meta?.color ?? '#8B78D4',
      value: bucket.value,
      share: (bucket.value / monthExpense) * 100,
    };
  }

  let tip: string;
  if (!hasActivity) {
    tip = 'Add your first transaction this month to see your money pulse.';
  } else if (monthIncome <= 0) {
    tip = `No income logged yet in ${monthLabel}. You’ve spent ${formatCurrency(monthExpense, displayCurrency)} so far.`;
  } else if (savingsRate !== null && savingsRate >= 30) {
    tip = `Strong month — you’re keeping ${Math.round(savingsRate)}% of what you earn.`;
  } else if (savingsRate !== null && savingsRate >= 10) {
    tip = `You’re saving ${Math.round(savingsRate)}% of income. Trim one flexible category to nudge it higher.`;
  } else if (savingsRate !== null && savingsRate >= 0) {
    tip = `Savings are tight this month. A small cut in ${topCategory?.label ?? 'flexible spends'} could help.`;
  } else {
    tip = 'Spending is above income this month. Review flexible spends before month-end.';
  }

  return {
    monthLabel,
    hasActivity,
    monthIncome,
    monthExpense,
    savingsRate,
    topCategory,
    biggestExpense,
    tip,
  };
}
