/* ─────────────────────────────────────────────────────────────
   Shared domain types
   Used by both the UI and every backend adapter.
   ───────────────────────────────────────────────────────────── */

export type CurrencyCode =
  | 'INR'
  | 'USD'
  | 'EUR'
  | 'GBP'
  | 'AED'
  | 'SGD'
  | 'AUD'
  | 'CAD'
  | 'JPY';

export type TransactionType = 'income' | 'expense';

export type CategoryId =
  | 'food'
  | 'travel'
  | 'bills'
  | 'shopping'
  | 'salary'
  | 'other';

export interface Transaction {
  id: string;
  title: string;
  amount: number;
  type: TransactionType;
  category: CategoryId;
  currency: CurrencyCode;
  /** Local calendar date in YYYY-MM-DD format. */
  occurredOn: string;
  createdAt: string;
}

export type TransactionInput = Omit<Transaction, 'id' | 'createdAt'>;

export interface Profile {
  id: string;
  fullName: string;
  email: string;
  preferredCurrency: CurrencyCode;
  createdAt: string;
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  /** True only for the app owner (app_admins in Supabase, VITE_ADMIN_EMAIL locally). */
  isAdmin: boolean;
  /**
   * Supabase mode only: set when the `is_current_user_admin` check itself failed
   * (for example the SQL migration has not been applied yet), so the UI can
   * explain why owner access was denied.
   */
  adminCheckError?: string | null;
}

export interface SignUpResult {
  /** True when the user must click a verification link before they can sign in. */
  needsVerification: boolean;
  message?: string;
  user?: AuthUser;
}

export interface HeartbeatPayload {
  sessionId: string;
  visitorId: string;
  seconds: number;
  path: string;
  userAgent: string;
  user: AuthUser | null;
}

/* ── Admin usage analytics (privacy-safe metadata only) ───── */

export interface AdminVisitor {
  visitorId: string;
  displayName: string | null;
  /** Only populated for signed-in members. Visible to the app owner only. */
  email: string | null;
  isRegistered: boolean;
  sessionCount: number;
  totalSeconds: number;
  firstSeenAt: string;
  lastSeenAt: string;
  device: string;
}

export interface AdminUsageTotals {
  visitors: number;
  registeredVisitors: number;
  sessions: number;
  totalSeconds: number;
  avgSecondsPerVisitor: number;
  activeToday: number;
  activeNow: number;
}

export interface AdminUsageOverview {
  generatedAt: string;
  totals: AdminUsageTotals;
  visitors: AdminVisitor[];
}

export type BackendMode = 'mock' | 'supabase';

/* ── The single contract every backend adapter implements ── */

export interface BudgetBackend {
  readonly mode: BackendMode;

  auth: {
    getSession(): Promise<AuthUser | null>;
    onAuthStateChange(callback: (user: AuthUser | null) => void): () => void;
    signIn(email: string, password: string): Promise<AuthUser>;
    signUp(fullName: string, email: string, password: string): Promise<SignUpResult>;
    signOut(): Promise<void>;
    resendVerification(email: string): Promise<void>;
    requestPasswordReset(email: string): Promise<void>;
    /** Completes an email-confirmation or recovery redirect (code or token hash). */
    completeAuthRedirect(search: string, hash: string): Promise<AuthUser | null>;
    updatePassword(password: string): Promise<void>;
  };

  transactions: {
    list(userId: string): Promise<Transaction[]>;
    create(userId: string, input: TransactionInput): Promise<Transaction>;
    remove(userId: string, id: string): Promise<void>;
  };

  profile: {
    get(user: AuthUser): Promise<Profile>;
    updatePreferredCurrency(userId: string, currency: CurrencyCode): Promise<void>;
  };

  usage: {
    heartbeat(payload: HeartbeatPayload): Promise<void>;
    adminOverview(): Promise<AdminUsageOverview>;
  };
}
