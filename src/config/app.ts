import type {
  CategoryId,
  CurrencyCode,
  TransactionType,
} from '../types';

/* ─────────────────────────────────────────────────────────────
   Brand + app configuration
   Rename the app here — the name is used across every page.
   ───────────────────────────────────────────────────────────── */

export const APP_CONFIG = {
  name: 'Paisa',
  tagline: 'Money, made clear.',
  description:
    'A calm, private budget tracker for students and young professionals.',
  defaultCurrency: 'INR' as CurrencyCode,
} as const;

export const DEMO_CREDENTIALS = {
  email: 'demo@paisa.app',
  password: 'demo1234',
  fullName: 'Aarav Sharma',
} as const;

/* ─────────────────────────────────────────────────────────────
   Currencies
   `inrPerUnit` = how many INR one unit of the currency is worth.
   These are indicative static rates so the demo works offline.
   Swap them for a live FX feed later — every calculation flows
   through `convertCurrency()` in src/lib/format.ts.
   ───────────────────────────────────────────────────────────── */

export interface CurrencyMeta {
  code: CurrencyCode;
  symbol: string;
  name: string;
  locale: string;
  inrPerUnit: number;
  decimals: number;
}

export const CURRENCIES: Record<CurrencyCode, CurrencyMeta> = {
  INR: {
    code: 'INR',
    symbol: '₹',
    name: 'Indian Rupee',
    locale: 'en-IN',
    inrPerUnit: 1,
    decimals: 2,
  },
  USD: {
    code: 'USD',
    symbol: '$',
    name: 'US Dollar',
    locale: 'en-US',
    inrPerUnit: 88.4,
    decimals: 2,
  },
  EUR: {
    code: 'EUR',
    symbol: '€',
    name: 'Euro',
    locale: 'en-IE',
    inrPerUnit: 96.2,
    decimals: 2,
  },
  GBP: {
    code: 'GBP',
    symbol: '£',
    name: 'British Pound',
    locale: 'en-GB',
    inrPerUnit: 112.5,
    decimals: 2,
  },
  AED: {
    code: 'AED',
    symbol: 'AED',
    name: 'UAE Dirham',
    locale: 'en-AE',
    inrPerUnit: 24.07,
    decimals: 2,
  },
  SGD: {
    code: 'SGD',
    symbol: 'S$',
    name: 'Singapore Dollar',
    locale: 'en-SG',
    inrPerUnit: 65.8,
    decimals: 2,
  },
  AUD: {
    code: 'AUD',
    symbol: 'A$',
    name: 'Australian Dollar',
    locale: 'en-AU',
    inrPerUnit: 58.1,
    decimals: 2,
  },
  CAD: {
    code: 'CAD',
    symbol: 'C$',
    name: 'Canadian Dollar',
    locale: 'en-CA',
    inrPerUnit: 63.5,
    decimals: 2,
  },
  JPY: {
    code: 'JPY',
    symbol: '¥',
    name: 'Japanese Yen',
    locale: 'ja-JP',
    inrPerUnit: 0.56,
    decimals: 0,
  },
};

export const CURRENCY_OPTIONS: CurrencyMeta[] = Object.values(CURRENCIES);

/* ─────────────────────────────────────────────────────────────
   Categories
   Income → salary, other
   Expense → food, travel, bills, shopping, other
   ───────────────────────────────────────────────────────────── */

export interface CategoryMeta {
  id: CategoryId;
  label: string;
  color: string;
  tint: string;
  types: TransactionType[];
}

export const CATEGORIES: CategoryMeta[] = [
  {
    id: 'food',
    label: 'Food',
    color: '#E39A3B',
    tint: '#FBF1E1',
    types: ['expense'],
  },
  {
    id: 'travel',
    label: 'Travel',
    color: '#2C8D80',
    tint: '#E4F2EF',
    types: ['expense'],
  },
  {
    id: 'bills',
    label: 'Bills',
    color: '#5C7FD9',
    tint: '#EAF0FC',
    types: ['expense'],
  },
  {
    id: 'shopping',
    label: 'Shopping',
    color: '#DC6F8E',
    tint: '#FBEBF0',
    types: ['expense'],
  },
  {
    id: 'salary',
    label: 'Salary',
    color: '#238A66',
    tint: '#E4F3EC',
    types: ['income'],
  },
  {
    id: 'other',
    label: 'Other',
    color: '#8B78D4',
    tint: '#EFECF9',
    types: ['income', 'expense'],
  },
];

export const CATEGORY_MAP: Record<CategoryId, CategoryMeta> = CATEGORIES.reduce(
  (accumulator, category) => {
    accumulator[category.id] = category;
    return accumulator;
  },
  {} as Record<CategoryId, CategoryMeta>,
);

export const CATEGORY_IDS = CATEGORIES.map((category) => category.id);

export function categoriesForType(type: TransactionType): CategoryMeta[] {
  return CATEGORIES.filter((category) => category.types.includes(type));
}

export function isValidCategoryForType(
  type: TransactionType,
  category: CategoryId,
): boolean {
  return CATEGORY_MAP[category]?.types.includes(type) ?? false;
}

export const INCOME_COLOR = '#238A66';
export const EXPENSE_COLOR = '#E39A3B';
