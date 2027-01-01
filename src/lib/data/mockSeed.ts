import type {
  CategoryId,
  CurrencyCode,
  Transaction,
  TransactionType,
} from '../../types';
import { toISODate } from '../format';

/* ─────────────────────────────────────────────────────────────
   Seeded mock data
   Dates are generated relative to "today" so the dashboard always
   looks alive, with real activity across the last 6 months.
   ───────────────────────────────────────────────────────────── */

interface SeedEntry {
  id: string;
  date: Date;
  hour: number;
  minute: number;
  title: string;
  amount: number;
  type: TransactionType;
  category: CategoryId;
  currency: CurrencyCode;
}

interface MonthContext {
  age: number;
  dateForDay: (day: number) => Date | null;
}

function buildContext(now: Date, age: number): MonthContext {
  const base = new Date(now.getFullYear(), now.getMonth() - age, 1);
  const lastDay = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
  return {
    age,
    dateForDay(day: number): Date | null {
      // Never seed future-dated entries in the current month.
      if (age === 0 && day > now.getDate()) return null;
      return new Date(base.getFullYear(), base.getMonth(), Math.min(day, lastDay));
    },
  };
}

export function buildMockTransactions(now: Date = new Date()): Transaction[] {
  const entries: SeedEntry[] = [];

  const add = (
    month: MonthContext,
    day: number,
    hour: number,
    minute: number,
    key: string,
    title: string,
    amount: number,
    type: TransactionType,
    category: CategoryId,
    currency: CurrencyCode = 'INR',
  ): void => {
    const date = month.dateForDay(day);
    if (!date) return;
    entries.push({
      id: `seed-${month.age}-${key}`,
      date,
      hour,
      minute,
      title,
      amount,
      type,
      category,
      currency,
    });
  };

  // Six months of believable student / young-professional finances.
  for (let age = 5; age >= 0; age -= 1) {
    const month = buildContext(now, age);

    add(month, 1, 9, 0, 'salary', 'Monthly salary', age === 5 ? 48000 : age === 2 ? 56000 : 52000, 'income', 'salary');
    add(month, 2, 8, 30, 'rent', 'House rent', 12000, 'expense', 'bills');
    add(month, 5, 19, 15, 'groceries', 'Groceries', 2350 + (age % 3) * 180, 'expense', 'food');
    add(month, 8, 7, 45, 'gym', 'Gym & wellness', 1200, 'expense', 'other');

    if (age % 2 === 1) {
      add(month, 9, 21, 10, 'gig', 'Weekend design gig', 3500, 'income', 'other');
    } else {
      add(month, 17, 12, 20, 'cashback', 'Cashback & rewards', 240 + age * 20, 'income', 'other');
    }

    add(month, 11, 20, 40, 'dining', 'Dining out', 1150 + (age % 4) * 150, 'expense', 'food');
    add(month, 14, 10, 5, 'commute', 'Metro & cab rides', 780 + (age % 3) * 90, 'expense', 'travel');
    add(month, 16, 18, 25, 'mobile', 'Mobile recharge', 599, 'expense', 'bills');
    add(month, 20, 11, 0, 'electricity', 'Electricity bill', 1450 + (age % 4) * 160, 'expense', 'bills');
    add(month, 22, 17, 30, 'coffee', 'Coffee & snacks', 420 + (age % 3) * 60, 'expense', 'food');
    add(month, 25, 13, 20, 'shopping', 'Online shopping', 1899 + (age % 4) * 250, 'expense', 'shopping');
    add(month, 27, 18, 0, 'outing', 'Weekend outing', 1650 + (age % 2) * 250, 'expense', 'travel');

    if (age === 1 || age === 4) {
      add(month, 19, 6, 40, 'subscriptions', 'Notion + Spotify', 14.99, 'expense', 'shopping', 'USD');
    }
    if (age === 3) {
      add(month, 12, 15, 10, 'course', 'Coursera course', 29, 'expense', 'other', 'USD');
    }
  }

  // A little "today" activity so the newest row always feels current.
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  entries.push({
    id: 'seed-today-coffee',
    date: today,
    hour: 8,
    minute: 15,
    title: 'Filter coffee & breakfast',
    amount: 260,
    type: 'expense',
    category: 'food',
    currency: 'INR',
  });

  return entries
    .map<Transaction>((entry) => {
      const createdAt = new Date(
        entry.date.getFullYear(),
        entry.date.getMonth(),
        entry.date.getDate(),
        entry.hour,
        entry.minute,
        0,
        0,
      ).toISOString();
      return {
        id: entry.id,
        title: entry.title,
        amount: entry.amount,
        type: entry.type,
        category: entry.category,
        currency: entry.currency,
        occurredOn: toISODate(entry.date),
        createdAt,
      };
    })
    .sort(
      (a, b) =>
        b.occurredOn.localeCompare(a.occurredOn) ||
        b.createdAt.localeCompare(a.createdAt),
    );
}

/* ── Privacy-safe usage seed for the public admin dashboard ── */

export interface MockUsageSeedRecord {
  visitorId: string;
  userId: string | null;
  displayName: string | null;
  email: string | null;
  sessionIds: string[];
  totalSeconds: number;
  firstSeenAt: string;
  lastSeenAt: string;
  userAgent: string;
}

interface UsageSeedSpec {
  userId: string | null;
  displayName: string | null;
  email: string | null;
  sessions: number;
  totalSeconds: number;
  firstDaysAgo: number;
  lastMinutesAgo: number;
  userAgent: string;
}

const UA = {
  chromeWindows:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  safariIphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  chromeAndroid:
    'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  firefoxMac:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7; rv:133.0) Gecko/20100101 Firefox/133.0',
  edgeWindows:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
} as const;

const USAGE_SEEDS: UsageSeedSpec[] = [
  {
    userId: 'seed-user-dev',
    displayName: 'Dev Malhotra',
    email: 'dev.malhotra@gmail.com',
    sessions: 6,
    totalSeconds: 34920,
    firstDaysAgo: 28,
    lastMinutesAgo: 1,
    userAgent: UA.chromeWindows,
  },
  {
    userId: 'seed-user-meera',
    displayName: 'Meera Iyer',
    email: 'meera.iyer@gmail.com',
    sessions: 4,
    totalSeconds: 12120,
    firstDaysAgo: 12,
    lastMinutesAgo: 3,
    userAgent: UA.safariIphone,
  },
  {
    userId: null,
    displayName: null,
    email: null,
    sessions: 1,
    totalSeconds: 360,
    firstDaysAgo: 0,
    lastMinutesAgo: 1,
    userAgent: UA.chromeAndroid,
  },
  {
    userId: null,
    displayName: null,
    email: null,
    sessions: 2,
    totalSeconds: 840,
    firstDaysAgo: 3,
    lastMinutesAgo: 12,
    userAgent: UA.firefoxMac,
  },
  {
    userId: 'seed-user-rohan',
    displayName: 'Rohan Gupta',
    email: 'rohan.gupta@gmail.com',
    sessions: 3,
    totalSeconds: 6480,
    firstDaysAgo: 9,
    lastMinutesAgo: 26,
    userAgent: UA.edgeWindows,
  },
  {
    userId: 'seed-user-ananya',
    displayName: 'Ananya Rao',
    email: 'ananya.rao@outlook.com',
    sessions: 5,
    totalSeconds: 21900,
    firstDaysAgo: 21,
    lastMinutesAgo: 80,
    userAgent: UA.safariIphone,
  },
  {
    userId: null,
    displayName: null,
    email: null,
    sessions: 1,
    totalSeconds: 240,
    firstDaysAgo: 0,
    lastMinutesAgo: 180,
    userAgent: UA.chromeWindows,
  },
  {
    userId: 'seed-user-kabir',
    displayName: 'Kabir Singh',
    email: 'kabir.singh@yahoo.in',
    sessions: 2,
    totalSeconds: 2280,
    firstDaysAgo: 4,
    lastMinutesAgo: 60 * 20,
    userAgent: UA.chromeAndroid,
  },
  {
    userId: 'seed-user-sneha',
    displayName: 'Sneha Patel',
    email: 'sneha.patel@gmail.com',
    sessions: 1,
    totalSeconds: 720,
    firstDaysAgo: 2,
    lastMinutesAgo: 60 * 36,
    userAgent: UA.chromeWindows,
  },
  {
    userId: null,
    displayName: null,
    email: null,
    sessions: 3,
    totalSeconds: 1320,
    firstDaysAgo: 8,
    lastMinutesAgo: 60 * 49,
    userAgent: UA.safariIphone,
  },
  {
    userId: null,
    displayName: null,
    email: null,
    sessions: 1,
    totalSeconds: 130,
    firstDaysAgo: 5,
    lastMinutesAgo: 60 * 24 * 5,
    userAgent: UA.edgeWindows,
  },
];

export function buildMockUsageSeed(now: Date = new Date()): MockUsageSeedRecord[] {
  return USAGE_SEEDS.map((spec, index) => {
    const visitorId = `b1a2c3d4-0000-4000-8000-${String(index + 1).padStart(12, '0')}`;
    const first = new Date(now.getTime() - spec.firstDaysAgo * 86_400_000);
    const last = new Date(now.getTime() - spec.lastMinutesAgo * 60_000);
    // Keep firstSeen <= lastSeen even for brand-new same-day visitors.
    const firstSeenAt = new Date(Math.min(first.getTime(), last.getTime() - 60_000)).toISOString();
    return {
      visitorId,
      userId: spec.userId,
      displayName: spec.displayName,
      email: spec.email,
      sessionIds: Array.from({ length: spec.sessions }, (_, idx) => `${visitorId}-s${idx + 1}`),
      totalSeconds: spec.totalSeconds,
      firstSeenAt,
      lastSeenAt: last.toISOString(),
      userAgent: spec.userAgent,
    };
  });
}
