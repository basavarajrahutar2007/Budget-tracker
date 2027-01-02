import { useMemo, useRef, useState } from 'react';
import {
  Loader2,
  LockKeyhole,
  Plus,
  ReceiptText,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { CATEGORIES, CATEGORY_MAP } from '../../config/app';
import { convertCurrency, formatCurrency, formatDateLabel } from '../../lib/format';
import type { CategoryId, CurrencyCode, Transaction, TransactionType } from '../../types';
import { CategoryGlyph } from '../CategoryGlyph';
import { Modal } from '../ui/Modal';

type TypeFilter = 'all' | TransactionType;
type CategoryFilter = 'all' | CategoryId;

const TYPE_OPTIONS: Array<{ value: TypeFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'income', label: 'Income' },
  { value: 'expense', label: 'Expenses' },
];

interface TransactionListProps {
  transactions: Transaction[];
  currency: CurrencyCode;
  onDelete: (id: string) => Promise<void>;
  onAdd: () => void;
}

export function TransactionList({
  transactions,
  currency,
  onDelete,
  onAdd,
}: TransactionListProps) {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<Transaction | null>(null);
  const [deleting, setDeleting] = useState(false);
  const deletingRef = useRef(false);

  const activeFilterCount =
    (typeFilter !== 'all' ? 1 : 0) + (categoryFilter !== 'all' ? 1 : 0);
  const hasQuery = query.trim().length > 0;

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return transactions.filter((transaction) => {
      if (typeFilter !== 'all' && transaction.type !== typeFilter) return false;
      if (categoryFilter !== 'all' && transaction.category !== categoryFilter) return false;
      if (!needle) return true;
      const categoryLabel = CATEGORY_MAP[transaction.category]?.label ?? '';
      return (
        transaction.title.toLowerCase().includes(needle) ||
        categoryLabel.toLowerCase().includes(needle)
      );
    });
  }, [transactions, query, typeFilter, categoryFilter]);

  const clearFilters = () => {
    setTypeFilter('all');
    setCategoryFilter('all');
  };

  const clearEverything = () => {
    setQuery('');
    setTypeFilter('all');
    setCategoryFilter('all');
  };

  const requestCloseDelete = () => {
    if (deleting) return;
    setPendingDelete(null);
  };

  const confirmDelete = async () => {
    if (!pendingDelete || deletingRef.current) return;
    deletingRef.current = true;
    setDeleting(true);
    try {
      await onDelete(pendingDelete.id);
      setPendingDelete(null);
    } catch {
      // The parent surfaces the error toast; keep the dialog open so the user can retry.
    } finally {
      deletingRef.current = false;
      setDeleting(false);
    }
  };

  const countLabel =
    filtered.length === transactions.length
      ? `${transactions.length}`
      : `${filtered.length} of ${transactions.length}`;

  return (
    <>
      <section
        className="card txn-card reveal"
        id="transactions"
        aria-labelledby="txn-list-title"
      >
        <header className="card-head card-head--row">
          <div>
            <p className="eyebrow">Ledger</p>
            <h2 id="txn-list-title">Recent transactions</h2>
            <p className="card-sub">Every rupee, accounted for.</p>
          </div>
          {transactions.length > 0 && (
            <span className="count-pill" aria-label={`${countLabel} transactions shown`}>
              {countLabel}
            </span>
          )}
        </header>

        {transactions.length === 0 ? (
          <div className="txn-empty">
            <span className="txn-empty__art" aria-hidden="true">
              <ReceiptText size={30} strokeWidth={1.7} />
            </span>
            <h3>No transactions yet</h3>
            <p>
              Your first entry takes about ten seconds. Add a salary, a coffee, or
              anything in between.
            </p>
            <button type="button" className="btn btn-primary btn-sm" onClick={onAdd}>
              <Plus size={16} strokeWidth={2.4} aria-hidden="true" />
              Add your first transaction
            </button>
          </div>
        ) : (
          <>
            <div className="txn-toolbar">
              <div className="search-field">
                <Search size={17} strokeWidth={2} aria-hidden="true" />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search by title or category…"
                  aria-label="Search transactions"
                />
                {hasQuery && (
                  <button
                    type="button"
                    className="search-field__clear"
                    onClick={() => setQuery('')}
                    aria-label="Clear search"
                  >
                    <X size={15} aria-hidden="true" />
                  </button>
                )}
              </div>

              <button
                type="button"
                className={`filter-btn${filtersOpen || activeFilterCount > 0 ? ' is-active' : ''}`}
                onClick={() => setFiltersOpen((current) => !current)}
                aria-expanded={filtersOpen}
                aria-controls="txn-filter-panel"
              >
                <SlidersHorizontal size={16} strokeWidth={2.1} aria-hidden="true" />
                <span>Filter</span>
                {activeFilterCount > 0 && (
                  <span className="filter-btn__count" aria-label={`${activeFilterCount} active`}>
                    {activeFilterCount}
                  </span>
                )}
              </button>
            </div>

            {filtersOpen && (
              <div className="filter-panel" id="txn-filter-panel">
                <div className="filter-group">
                  <span className="filter-group__label">Type</span>
                  <div className="segmented" role="group" aria-label="Filter by type">
                    {TYPE_OPTIONS.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        className={`segmented__btn${typeFilter === option.value ? ' is-active' : ''}`}
                        aria-pressed={typeFilter === option.value}
                        onClick={() => setTypeFilter(option.value)}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="filter-group">
                  <span className="filter-group__label">Category</span>
                  <div className="chip-row" role="group" aria-label="Filter by category">
                    <button
                      type="button"
                      className={`filter-chip${categoryFilter === 'all' ? ' is-active' : ''}`}
                      aria-pressed={categoryFilter === 'all'}
                      onClick={() => setCategoryFilter('all')}
                    >
                      All categories
                    </button>
                    {CATEGORIES.map((category) => (
                      <button
                        key={category.id}
                        type="button"
                        className={`filter-chip${categoryFilter === category.id ? ' is-active' : ''}`}
                        aria-pressed={categoryFilter === category.id}
                        onClick={() =>
                          setCategoryFilter((current) =>
                            current === category.id ? 'all' : category.id,
                          )
                        }
                      >
                        <i
                          className="filter-chip__dot"
                          style={{ backgroundColor: category.color }}
                          aria-hidden="true"
                        />
                        {category.label}
                      </button>
                    ))}
                  </div>
                </div>

                {activeFilterCount > 0 && (
                  <button type="button" className="filter-clear" onClick={clearFilters}>
                    Clear filters
                  </button>
                )}
              </div>
            )}

            {filtered.length === 0 ? (
              <div className="txn-empty txn-empty--small">
                <span className="icon-tile icon-tile--soft" aria-hidden="true">
                  <Search size={20} strokeWidth={2} />
                </span>
                <h3>No matching transactions</h3>
                <p>Try a different search or loosen the filters a little.</p>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={clearEverything}
                >
                  Clear search &amp; filters
                </button>
              </div>
            ) : (
              <div className="txn-list-wrap">
                <ul className="txn-list" aria-label="Transactions">
                  {filtered.map((transaction) => {
                    const meta = CATEGORY_MAP[transaction.category];
                    const converted = convertCurrency(
                      transaction.amount,
                      transaction.currency,
                      currency,
                    );
                    const showConverted = transaction.currency !== currency;
                    const isIncome = transaction.type === 'income';

                    return (
                      <li key={transaction.id} className="txn-row">
                        <span
                          className="category-badge"
                          style={{
                            backgroundColor: `var(--cat-${transaction.category}-tint)`,
                            color: `var(--cat-${transaction.category}-ink)`,
                          }}
                          aria-hidden="true"
                        >
                          <CategoryGlyph category={transaction.category} />
                        </span>

                        <div className="txn-row__main">
                          <p className="txn-row__title">{transaction.title}</p>
                          <p className="txn-row__meta">
                            <span>{meta.label}</span>
                            <span>{formatDateLabel(transaction.occurredOn)}</span>
                          </p>
                        </div>

                        <div className="txn-row__amount-wrap">
                          <p
                            className={`txn-row__amount txn-row__amount--${transaction.type}`}
                          >
                            <span className="sr-only">{isIncome ? 'Income' : 'Expense'}: </span>
                            {isIncome ? '+' : '−'}
                            {formatCurrency(transaction.amount, transaction.currency)}
                          </p>
                          {showConverted && (
                            <p className="txn-row__converted">
                              ≈ {formatCurrency(converted, currency)}
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          className="txn-row__delete"
                          onClick={() => setPendingDelete(transaction)}
                          aria-label={`Delete ${transaction.title}`}
                          title="Delete transaction"
                        >
                          <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            <p className="txn-privacy">
              <LockKeyhole size={13} strokeWidth={2.1} aria-hidden="true" />
              Only you can see these transactions.
            </p>
          </>
        )}
      </section>

      <Modal
        open={Boolean(pendingDelete)}
        onClose={requestCloseDelete}
        titleId="delete-txn-title"
        className="confirm-modal"
      >
        {pendingDelete && (
          <>
            <div className="confirm-modal__icon" aria-hidden="true">
              <Trash2 size={20} strokeWidth={2} />
            </div>
            <h2 id="delete-txn-title">Delete this transaction?</h2>
            <p className="confirm-modal__text">
              <strong>{pendingDelete.title}</strong> (
              {formatCurrency(pendingDelete.amount, pendingDelete.currency)}) will be
              removed permanently. Your totals and charts will update right away.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={requestCloseDelete}
                disabled={deleting}
                data-autofocus
              >
                Keep it
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={confirmDelete}
                disabled={deleting}
              >
                {deleting ? (
                  <Loader2 size={17} className="spin" aria-hidden="true" />
                ) : (
                  <Trash2 size={16} strokeWidth={2.1} aria-hidden="true" />
                )}
                {deleting ? 'Deleting…' : 'Delete transaction'}
              </button>
            </div>
          </>
        )}
      </Modal>
    </>
  );
}
