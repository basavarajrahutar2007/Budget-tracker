import { CURRENCIES, APP_CONFIG } from '../config/app';
import type { CurrencyCode } from '../types';

/* ── Currency conversion ───────────────────────────────────── */

/** Convert an amount between currencies via the INR base table. */
export function convertCurrency(
  amount: number,
  from: CurrencyCode,
  to: CurrencyCode,
): number {
  if (from === to) return amount;
  const fromRate = CURRENCIES[from]?.inrPerUnit ?? 1;
  const toRate = CURRENCIES[to]?.inrPerUnit ?? 1;
  return (amount * fromRate) / toRate;
}

/**
 * Format a number as currency using the locale that belongs to it.
 * Whole totals stay clean (no trailing .00); fractional totals get 2 decimals.
 */
export function formatCurrency(
  amount: number,
  currency: CurrencyCode = APP_CONFIG.defaultCurrency,
  options: { alwaysDecimals?: boolean } = {},
): string {
  const meta = CURRENCIES[currency];
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const hasFraction = Math.abs(safeAmount % 1) > 0.004;
  const decimals = options.alwaysDecimals
    ? meta.decimals
    : hasFraction || meta.decimals === 0
      ? meta.decimals
      : 0;

  try {
    return new Intl.NumberFormat(meta.locale, {
      style: 'currency',
      currency,
      currencyDisplay: 'narrowSymbol',
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(safeAmount);
  } catch {
    return `${meta.symbol}${safeAmount.toFixed(decimals)}`;
  }
}

/**
 * Short currency label for chart axes: ₹1.2L, ₹45k, $1.2M, etc.
 * Uses Indian lakh/crore grouping for INR and K/M/B elsewhere.
 */
export function formatCompactCurrency(
  amount: number,
  currency: CurrencyCode = APP_CONFIG.defaultCurrency,
): string {
  const symbol = CURRENCIES[currency].symbol;
  const value = Number.isFinite(amount) ? amount : 0;
  const sign = value < 0 ? '-' : '';
  const absolute = Math.abs(value);

  const trim = (input: number): string => {
    const fixed = input >= 100 ? input.toFixed(0) : input.toFixed(1);
    return fixed.replace(/\.0$/, '');
  };

  if (currency === 'INR') {
    if (absolute >= 1_00_00_000) return `${sign}${symbol}${trim(absolute / 1_00_00_000)}Cr`;
    if (absolute >= 1_00_000) return `${sign}${symbol}${trim(absolute / 1_00_000)}L`;
    if (absolute >= 1_000) return `${sign}${symbol}${trim(absolute / 1_000)}k`;
    return `${sign}${symbol}${Math.round(absolute)}`;
  }

  if (absolute >= 1_000_000_000) return `${sign}${symbol}${trim(absolute / 1_000_000_000)}B`;
  if (absolute >= 1_000_000) return `${sign}${symbol}${trim(absolute / 1_000_000)}M`;
  if (absolute >= 1_000) return `${sign}${symbol}${trim(absolute / 1_000)}k`;
  return `${sign}${symbol}${Math.round(absolute)}`;
}

/* ── Dates (all local-time safe) ───────────────────────────── */

export function toISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseISODate(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) return new Date(NaN);
  return new Date(year, month - 1, day);
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  next.setDate(next.getDate() + days);
  return next;
}

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** "Today", "Yesterday", or "12 Dec" / "12 Dec 2026". */
export function formatDateLabel(isoDate: string, now: Date = new Date()): string {
  const date = parseISODate(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  const diffDays = Math.round(
    (startOfDay(now).getTime() - startOfDay(date).getTime()) / 86_400_000,
  );
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays === -1) return 'Tomorrow';
  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
}

export function formatGreetingDate(now: Date = new Date()): string {
  return now.toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

export function getGreeting(now: Date = new Date()): string {
  const hour = now.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

/* ── People & time ─────────────────────────────────────────── */

export function initials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function firstName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return 'there';
  return trimmed.split(/\s+/)[0];
}

/** Privacy-friendly email: "user@example.com" → "u***@example.com". */
export function maskEmail(email: string): string {
  const trimmed = email.trim();
  const atIndex = trimmed.indexOf('@');
  if (atIndex <= 0) return '•••';
  return `${trimmed[0]}***${trimmed.slice(atIndex)}`;
}

/** "42s", "14m", "2h 05m" — wait, compact: "2h 5m", "3d 4h". */
export function formatDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  if (seconds < 60) return `${seconds}s`;
  const totalMinutes = Math.floor(seconds / 60);
  if (totalMinutes < 60) return `${totalMinutes}m`;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours < 24) return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  const days = Math.floor(hours / 24);
  const remainingHours = hours % 24;
  return remainingHours > 0 ? `${days}d ${remainingHours}h` : `${days}d`;
}

/** "Just now", "4 min ago", "2 hr ago", "Yesterday", "3 days ago", or a date. */
export function formatRelativeTime(isoTimestamp: string, now: number = Date.now()): string {
  const then = new Date(isoTimestamp).getTime();
  if (Number.isNaN(then)) return '—';
  const diffSeconds = Math.max(0, Math.floor((now - then) / 1000));
  if (diffSeconds < 45) return 'Just now';
  if (diffSeconds < 3600) return `${Math.max(1, Math.floor(diffSeconds / 60))} min ago`;
  if (diffSeconds < 86_400) return `${Math.floor(diffSeconds / 3600)} hr ago`;
  if (diffSeconds < 172_800) return 'Yesterday';
  if (diffSeconds < 604_800) return `${Math.floor(diffSeconds / 86_400)} days ago`;
  const date = new Date(then);
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    ...(date.getFullYear() === new Date(now).getFullYear() ? {} : { year: 'numeric' }),
  });
}

/** Friendly error message extraction for catches. */
export function errorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (error instanceof Error && error.message.trim()) return error.message;
  return fallback;
}
