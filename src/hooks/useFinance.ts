import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { APP_CONFIG } from '../config/app';
import { backend } from '../lib/data';
import { errorMessage } from '../lib/format';
import type { CurrencyCode, Transaction, TransactionInput } from '../types';

function sortTransactions(items: Transaction[]): Transaction[] {
  return [...items].sort(
    (a, b) =>
      b.occurredOn.localeCompare(a.occurredOn) ||
      b.createdAt.localeCompare(a.createdAt),
  );
}

export interface FinanceState {
  transactions: Transaction[];
  loading: boolean;
  loadError: string | null;
  reload(): void;
  displayCurrency: CurrencyCode;
  changeCurrency(currency: CurrencyCode): Promise<void>;
  addTransaction(input: TransactionInput): Promise<void>;
  deleteTransaction(id: string): Promise<void>;
}

/**
 * Owns the signed-in user's transactions + currency preference.
 * Every backend call goes through the shared `backend` adapter.
 */
export function useFinance(): FinanceState {
  const { user } = useAuth();
  const { toast } = useToast();

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [displayCurrency, setDisplayCurrency] = useState<CurrencyCode>(
    APP_CONFIG.defaultCurrency,
  );
  const [reloadKey, setReloadKey] = useState(0);

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  useEffect(() => {
    if (!user) {
      setTransactions([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setLoadError(null);

    (async () => {
      try {
        const [profile, list] = await Promise.all([
          backend.profile.get(user),
          backend.transactions.list(user.id),
        ]);
        if (cancelled) return;
        setDisplayCurrency(profile.preferredCurrency);
        setTransactions(sortTransactions(list));
      } catch (error) {
        if (cancelled) return;
        console.error('[paisa] Failed to load finance data:', error);
        setLoadError(
          errorMessage(error, 'We couldn’t load your finances. Please try again.'),
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user, reloadKey]);

  const changeCurrency = useCallback(
    async (currency: CurrencyCode) => {
      if (!user || currency === displayCurrency) return;
      const previous = displayCurrency;
      setDisplayCurrency(currency);
      try {
        await backend.profile.updatePreferredCurrency(user.id, currency);
        toast(`Totals now shown in ${currency}`, 'info');
      } catch (error) {
        setDisplayCurrency(previous);
        toast(
          errorMessage(error, 'We couldn’t save your currency preference.'),
          'error',
        );
      }
    },
    [user, displayCurrency, toast],
  );

  const addTransaction = useCallback(
    async (input: TransactionInput) => {
      if (!user) throw new Error('You need to be signed in to add a transaction.');
      const created = await backend.transactions.create(user.id, input);
      setTransactions((current) => sortTransactions([created, ...current]));
      toast('Transaction added');
    },
    [user, toast],
  );

  const deleteTransaction = useCallback(
    async (id: string) => {
      if (!user) throw new Error('You need to be signed in to delete a transaction.');
      const target = transactions.find((item) => item.id === id);
      try {
        await backend.transactions.remove(user.id, id);
        setTransactions((current) => current.filter((item) => item.id !== id));
        toast(target ? `“${target.title}” deleted` : 'Transaction deleted');
      } catch (error) {
        toast(
          errorMessage(error, 'We couldn’t delete that transaction. Please try again.'),
          'error',
        );
        throw error;
      }
    },
    [user, transactions, toast],
  );

  return {
    transactions,
    loading,
    loadError,
    reload,
    displayCurrency,
    changeCurrency,
    addTransaction,
    deleteTransaction,
  };
}
