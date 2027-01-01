import type { BudgetBackend } from '../../types';
import { mockBackend } from './mockBackend';
import { createSupabaseBackend } from './supabaseBackend';

/* ─────────────────────────────────────────────────────────────
   Backend selection
   Both env values present → Supabase (real Auth + Postgres)
   Otherwise               → Local (browser storage, no account server)
   Components never import either adapter directly.
   ───────────────────────────────────────────────────────────── */

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const backend: BudgetBackend = isSupabaseConfigured
  ? createSupabaseBackend(supabaseUrl, supabaseAnonKey)
  : mockBackend;

export const backendMode = backend.mode;
