import {
  APP_CONFIG,
  CURRENCIES,
  LOCAL_ADMIN_EMAIL,
  isValidCategoryForType,
} from '../../config/app';
import type {
  AdminUsageOverview,
  AdminVisitor,
  AuthUser,
  BudgetBackend,
  CurrencyCode,
  HeartbeatPayload,
  Profile,
  SignUpResult,
  Transaction,
  TransactionInput,
} from '../../types';
import { describeDevice } from '../device';
import { parseISODate, toISODate } from '../format';
import { AppError } from './errors';

/* ─────────────────────────────────────────────────────────────
   Local backend — runs the whole app in the browser using
   localStorage when Supabase env vars are not configured. It
   implements the exact same BudgetBackend contract as the
   Supabase adapter, so swapping is a one-file environment
   change. Local accounts stay on this device only.
   ───────────────────────────────────────────────────────────── */

const DB_KEY = 'paisa.mock.db.v1';
const SESSION_KEY = 'paisa.mock.session.v1';
const DB_VERSION = 1;

// Identifiers from the old seeded demo build. They are used only to purge
// that demo content from browsers that ran an earlier version.
const LEGACY_DEMO_USER_ID = 'demo-user-0001';
const LEGACY_DEMO_EMAIL = 'demo@paisa.app';
const LEGACY_SEED_VISITOR_PREFIX = 'b1a2c3d4-0000-4000-8000-';
const LEGACY_SEED_USER_PREFIX = 'seed-user-';

interface MockUser {
  id: string;
  fullName: string;
  email: string;
  salt: string;
  passwordHash: string;
  preferredCurrency: CurrencyCode;
  createdAt: string;
}

interface MockUsageRecord {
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

interface MockDb {
  version: number;
  users: MockUser[];
  transactions: Record<string, Transaction[]>;
  usage: MockUsageRecord[];
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/* ── Small storage + crypto helpers ────────────────────────── */

function readStorage<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function readSessionUserId(): string | null {
  try {
    return localStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

function writeSessionUserId(userId: string): void {
  try {
    localStorage.setItem(SESSION_KEY, userId);
  } catch {
    // Storage blocked (private mode). The in-memory flow still works for this tab.
  }
}

function clearSessionUserId(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore.
  }
}

let cachedDb: MockDb | null = null;
let loadingPromise: Promise<MockDb> | null = null;
// True once this tab has successfully read or written the DB key.
let storageHealthy = false;

function persist(db: MockDb): void {
  try {
    // If the user cleared site data while the app was open, don't let an
    // in-flight heartbeat resurrect the stale in-memory copy. Drop the cache
    // so the next read starts from a clean, empty database.
    if (storageHealthy && localStorage.getItem(DB_KEY) === null) {
      cachedDb = null;
      storageHealthy = false;
      return;
    }
    localStorage.setItem(DB_KEY, JSON.stringify(db));
    storageHealthy = true;
  } catch (error) {
    console.warn('[paisa] Could not persist local data to localStorage.', error);
  }
}

/**
 * Remove seeded demo content written by earlier builds (demo account, sample
 * transactions, sample admin visitors). Real local accounts, their
 * transactions and their real visit history are preserved.
 */
function stripLegacyDemoData(db: MockDb): boolean {
  let changed = false;

  const demoIds = new Set(
    db.users
      .filter(
        (user) =>
          user.id === LEGACY_DEMO_USER_ID ||
          user.email.toLowerCase() === LEGACY_DEMO_EMAIL,
      )
      .map((user) => user.id),
  );
  if (demoIds.size > 0) {
    db.users = db.users.filter((user) => !demoIds.has(user.id));
    changed = true;
  }

  for (const userId of Object.keys(db.transactions)) {
    if (demoIds.has(userId)) {
      delete db.transactions[userId];
      changed = true;
    }
  }

  const nextUsage: MockUsageRecord[] = [];
  for (const record of db.usage) {
    const seededVisitor =
      record.visitorId.startsWith(LEGACY_SEED_VISITOR_PREFIX) ||
      (record.userId?.startsWith(LEGACY_SEED_USER_PREFIX) ?? false);
    if (seededVisitor) {
      changed = true;
      continue;
    }

    // A genuine visit made while signed in to the old demo account stays as
    // an anonymous guest visit, so real activity is not lost.
    const demoIdentity =
      record.userId === LEGACY_DEMO_USER_ID ||
      (record.userId !== null && demoIds.has(record.userId)) ||
      record.email?.toLowerCase() === LEGACY_DEMO_EMAIL;
    if (demoIdentity) {
      record.userId = null;
      record.displayName = null;
      record.email = null;
      changed = true;
    }
    nextUsage.push(record);
  }
  db.usage = nextUsage;

  const sessionUserId = readSessionUserId();
  if (
    sessionUserId &&
    (sessionUserId === LEGACY_DEMO_USER_ID || demoIds.has(sessionUserId))
  ) {
    clearSessionUserId();
  }

  return changed;
}

function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let index = 0; index < byteLength; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** SHA-256 for local-only credentials. Supabase handles real auth in cloud mode. */
async function hashPassword(password: string, salt: string): Promise<string> {
  const payload = `${salt}:${password}`;
  if (globalThis.crypto?.subtle) {
    const digest = await globalThis.crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(payload),
    );
    return Array.from(new Uint8Array(digest), (byte) =>
      byte.toString(16).padStart(2, '0'),
    ).join('');
  }
  // Fallback for non-secure contexts. Never used for real credentials.
  let hash = 2166136261;
  for (let index = 0; index < payload.length; index += 1) {
    hash ^= payload.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

async function loadDb(): Promise<MockDb> {
  if (cachedDb) return cachedDb;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    const stored = readStorage<MockDb>(DB_KEY);
    if (stored && stored.version === DB_VERSION && Array.isArray(stored.users)) {
      const db: MockDb = {
        version: DB_VERSION,
        users: stored.users,
        transactions:
          stored.transactions && typeof stored.transactions === 'object'
            ? stored.transactions
            : {},
        usage: Array.isArray(stored.usage) ? stored.usage : [],
      };
      const changed = stripLegacyDemoData(db);
      cachedDb = db;
      storageHealthy = true;
      if (changed) persist(db);
      return db;
    }

    // No demo content: a fresh browser starts with zero accounts and zero
    // transactions. People create their own account, and the dashboard starts
    // as a realistic clean slate.
    const db: MockDb = {
      version: DB_VERSION,
      users: [],
      transactions: {},
      usage: [],
    };
    cachedDb = db;
    persist(db);
    return db;
  })();

  try {
    return await loadingPromise;
  } finally {
    loadingPromise = null;
  }
}

/* ── Auth helpers ──────────────────────────────────────────── */

const authListeners = new Set<(user: AuthUser | null) => void>();

function isLocalAdminEmail(email: string | null | undefined): boolean {
  return Boolean(LOCAL_ADMIN_EMAIL) && (email ?? '').trim().toLowerCase() === LOCAL_ADMIN_EMAIL;
}

function toAuthUser(user: MockUser): AuthUser {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    isAdmin: isLocalAdminEmail(user.email),
  };
}

function notifyAuthListeners(user: AuthUser | null): void {
  authListeners.forEach((listener) => {
    try {
      listener(user);
    } catch (error) {
      console.error('[paisa] Auth listener failed', error);
    }
  });
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function assertEmail(email: string): void {
  if (!EMAIL_RE.test(email)) {
    throw new AppError('invalid_input', 'Please enter a valid email address.');
  }
}

function assertPassword(password: string, enforceStrength = false): void {
  if (enforceStrength) {
    if (password.length < 8) {
      throw new AppError('weak_password', 'Use at least 8 characters for your password.');
    }
    if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      throw new AppError('weak_password', 'Use at least one letter and one number in your password.');
    }
  } else if (!password) {
    throw new AppError('invalid_credentials', 'Please enter your password.');
  }
}

/* ── Transaction helpers ───────────────────────────────────── */

function normalizeInput(input: TransactionInput): TransactionInput {
  const title = input.title.trim();
  if (title.length < 1 || title.length > 80) {
    throw new AppError('invalid_input', 'Title must be between 1 and 80 characters.');
  }
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new AppError('invalid_input', 'Amount must be greater than zero.');
  }
  if (amount > 999_999_999_999.99) {
    throw new AppError('invalid_input', 'That amount is too large to record.');
  }
  if (input.type !== 'income' && input.type !== 'expense') {
    throw new AppError('invalid_input', 'Please choose income or expense.');
  }
  if (!isValidCategoryForType(input.type, input.category)) {
    throw new AppError('invalid_input', 'Please choose a category that matches the type.');
  }
  if (!CURRENCIES[input.currency]) {
    throw new AppError('invalid_input', 'Please choose a supported currency.');
  }
  const date = parseISODate(input.occurredOn);
  if (Number.isNaN(date.getTime()) || toISODate(date) !== input.occurredOn) {
    throw new AppError('invalid_input', 'Please choose a valid date.');
  }
  return {
    title,
    amount: Math.round(amount * 100) / 100,
    type: input.type,
    category: input.category,
    currency: input.currency,
    occurredOn: input.occurredOn,
  };
}

function sortTransactions(transactions: Transaction[]): Transaction[] {
  return [...transactions].sort(
    (a, b) =>
      b.occurredOn.localeCompare(a.occurredOn) ||
      b.createdAt.localeCompare(a.createdAt),
  );
}

/* ── Backend implementation ────────────────────────────────── */

export const mockBackend: BudgetBackend = {
  mode: 'mock',

  auth: {
    async getSession() {
      const db = await loadDb();
      const userId = readSessionUserId();
      if (!userId) return null;
      const user = db.users.find((candidate) => candidate.id === userId);
      if (!user) {
        clearSessionUserId();
        return null;
      }
      return toAuthUser(user);
    },

    onAuthStateChange(callback) {
      authListeners.add(callback);
      return () => {
        authListeners.delete(callback);
      };
    },

    async signIn(email, password) {
      const db = await loadDb();
      const normalizedEmail = normalizeEmail(email);
      assertEmail(normalizedEmail);
      assertPassword(password);

      const user = db.users.find((candidate) => candidate.email === normalizedEmail);
      if (!user) {
        throw new AppError(
          'invalid_credentials',
          'That email or password doesn’t look right. Please try again.',
        );
      }
      const candidateHash = await hashPassword(password, user.salt);
      if (candidateHash !== user.passwordHash) {
        throw new AppError(
          'invalid_credentials',
          'That email or password doesn’t look right. Please try again.',
        );
      }

      writeSessionUserId(user.id);
      const authUser = toAuthUser(user);
      notifyAuthListeners(authUser);
      return authUser;
    },

    async signUp(fullName, email, password): Promise<SignUpResult> {
      const db = await loadDb();
      const normalizedEmail = normalizeEmail(email);
      const cleanName = fullName.trim();

      if (cleanName.length < 2 || cleanName.length > 80) {
        throw new AppError('invalid_input', 'Please enter your name (2–80 characters).');
      }
      assertEmail(normalizedEmail);
      assertPassword(password, true);

      if (db.users.some((candidate) => candidate.email === normalizedEmail)) {
        throw new AppError(
          'email_in_use',
          'An account with this email already exists. Try signing in instead.',
        );
      }

      const salt = randomHex(12);
      const newUser: MockUser = {
        id: globalThis.crypto?.randomUUID
          ? globalThis.crypto.randomUUID()
          : `mock-user-${randomHex(8)}`,
        fullName: cleanName,
        email: normalizedEmail,
        salt,
        passwordHash: await hashPassword(password, salt),
        preferredCurrency: APP_CONFIG.defaultCurrency,
        createdAt: new Date().toISOString(),
      };

      db.users.push(newUser);
      db.transactions[newUser.id] = [];
      persist(db);

      // Local accounts are ready immediately; Supabase mode sends a real verification link.
      writeSessionUserId(newUser.id);
      const authUser = toAuthUser(newUser);
      notifyAuthListeners(authUser);
      return { needsVerification: false, user: authUser };
    },

    async signOut() {
      clearSessionUserId();
      notifyAuthListeners(null);
    },

    async resendVerification(email) {
      await loadDb();
      assertEmail(normalizeEmail(email));
      // Local accounts need no verification; nothing to resend.
    },

    async requestPasswordReset(email) {
      await loadDb();
      assertEmail(normalizeEmail(email));
      // Local mode has no mail server — the login page explains this.
    },

    async completeAuthRedirect() {
      return mockBackend.auth.getSession();
    },

    async updatePassword(password) {
      const db = await loadDb();
      const userId = readSessionUserId();
      const user = db.users.find((candidate) => candidate.id === userId);
      if (!user) {
        throw new AppError(
          'invalid_credentials',
          'Your reset link has expired. Please request a new one.',
        );
      }
      assertPassword(password, true);
      const salt = randomHex(12);
      user.salt = salt;
      user.passwordHash = await hashPassword(password, salt);
      persist(db);
    },
  },

  transactions: {
    async list(userId) {
      const db = await loadDb();
      return sortTransactions(db.transactions[userId] ?? []).map((item) => ({ ...item }));
    },

    async create(userId, input) {
      const db = await loadDb();
      if (!db.users.some((candidate) => candidate.id === userId)) {
        throw new AppError('not_found', 'Your session has expired. Please sign in again.');
      }
      const clean = normalizeInput(input);
      const transaction: Transaction = {
        ...clean,
        id: globalThis.crypto?.randomUUID
          ? globalThis.crypto.randomUUID()
          : `txn-${randomHex(8)}`,
        createdAt: new Date().toISOString(),
      };
      const existing = db.transactions[userId] ?? [];
      db.transactions[userId] = sortTransactions([transaction, ...existing]);
      persist(db);
      return { ...transaction };
    },

    async remove(userId, id) {
      const db = await loadDb();
      const existing = db.transactions[userId] ?? [];
      if (!existing.some((transaction) => transaction.id === id)) {
        throw new AppError('not_found', 'That transaction no longer exists.');
      }
      db.transactions[userId] = existing.filter((transaction) => transaction.id !== id);
      persist(db);
    },
  },

  profile: {
    async get(user: AuthUser): Promise<Profile> {
      const db = await loadDb();
      const record = db.users.find((candidate) => candidate.id === user.id);
      if (!record) {
        throw new AppError('not_found', 'Account not found. Please sign in again.');
      }
      return {
        id: record.id,
        fullName: record.fullName,
        email: record.email,
        preferredCurrency: record.preferredCurrency,
        createdAt: record.createdAt,
      };
    },

    async updatePreferredCurrency(userId, currency) {
      const db = await loadDb();
      if (!CURRENCIES[currency]) {
        throw new AppError('invalid_input', 'Unsupported currency.');
      }
      const record = db.users.find((candidate) => candidate.id === userId);
      if (!record) return;
      record.preferredCurrency = currency;
      persist(db);
    },
  },

  usage: {
    async heartbeat(payload: HeartbeatPayload) {
      const db = await loadDb();
      if (payload.visitorId.length < 8 || payload.visitorId.length > 64) return;

      const seconds = Math.max(0, Math.min(120, Math.round(payload.seconds || 0)));
      const nowIso = new Date().toISOString();
      const agent = payload.userAgent.slice(0, 300);
      let record = db.usage.find((entry) => entry.visitorId === payload.visitorId);

      if (!record) {
        record = {
          visitorId: payload.visitorId,
          userId: payload.user?.id ?? null,
          displayName: payload.user?.fullName ?? null,
          email: payload.user?.email ?? null,
          sessionIds: [payload.sessionId],
          totalSeconds: seconds,
          firstSeenAt: nowIso,
          lastSeenAt: nowIso,
          userAgent: agent,
        };
        db.usage.push(record);
      } else {
        if (!record.sessionIds.includes(payload.sessionId)) {
          record.sessionIds.push(payload.sessionId);
        }
        record.totalSeconds = Math.min(31_536_000, record.totalSeconds + seconds);
        record.lastSeenAt = nowIso;
        if (agent) record.userAgent = agent;
        // A guest session becomes a member once they sign in.
        if (payload.user) {
          record.userId = payload.user.id;
          record.displayName = payload.user.fullName;
          record.email = payload.user.email;
        }
      }
      persist(db);
    },

    async adminOverview(): Promise<AdminUsageOverview> {
      const db = await loadDb();
      const sessionUser = db.users.find((candidate) => candidate.id === readSessionUserId());
      if (!sessionUser || !isLocalAdminEmail(sessionUser.email)) {
        throw new AppError('forbidden', 'Only the app owner can view usage analytics.');
      }

      const now = new Date();
      const nowMs = now.getTime();
      const todayKey = now.toDateString();

      const visitors: AdminVisitor[] = db.usage
        .map((record) => {
          const isRegistered = Boolean(record.userId || record.email || record.displayName);
          const displayName = isRegistered
            ? record.displayName?.trim() ||
              (record.email ? record.email.split('@')[0] : 'Member')
            : null;
          return {
            visitorId: record.visitorId,
            displayName,
            email: isRegistered ? record.email : null,
            isRegistered,
            sessionCount: record.sessionIds.length,
            totalSeconds: record.totalSeconds,
            firstSeenAt: record.firstSeenAt,
            lastSeenAt: record.lastSeenAt,
            device: describeDevice(record.userAgent),
          };
        })
        .sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt));

      const totalSeconds = visitors.reduce((sum, visitor) => sum + visitor.totalSeconds, 0);
      const sessions = visitors.reduce((sum, visitor) => sum + visitor.sessionCount, 0);

      return {
        generatedAt: now.toISOString(),
        totals: {
          visitors: visitors.length,
          registeredVisitors: visitors.filter((visitor) => visitor.isRegistered).length,
          sessions,
          totalSeconds,
          avgSecondsPerVisitor: visitors.length
            ? Math.round(totalSeconds / visitors.length)
            : 0,
          activeToday: visitors.filter(
            (visitor) => new Date(visitor.lastSeenAt).toDateString() === todayKey,
          ).length,
          activeNow: visitors.filter(
            (visitor) => nowMs - new Date(visitor.lastSeenAt).getTime() <= 120_000,
          ).length,
        },
        visitors,
      };
    },
  },
};
