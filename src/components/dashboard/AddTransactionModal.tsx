import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  ChevronDown,
  Loader2,
  X,
} from 'lucide-react';
import {
  CURRENCY_OPTIONS,
  categoriesForType,
  isValidCategoryForType,
} from '../../config/app';
import { errorMessage, parseISODate, toISODate } from '../../lib/format';
import type {
  CategoryId,
  CurrencyCode,
  TransactionInput,
  TransactionType,
} from '../../types';
import { Modal } from '../ui/Modal';

interface AddTransactionModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (input: TransactionInput) => Promise<void>;
  defaultCurrency: CurrencyCode;
}

type FieldName = 'title' | 'amount' | 'category' | 'date';
type FieldErrors = Partial<Record<FieldName, string>>;

const MAX_AMOUNT = 999_999_999_999.99;

export function AddTransactionModal({
  open,
  onClose,
  onSubmit,
  defaultCurrency,
}: AddTransactionModalProps) {
  const [type, setType] = useState<TransactionType>('expense');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>(defaultCurrency);
  const [category, setCategory] = useState<CategoryId>('food');
  const [date, setDate] = useState(toISODate(new Date()));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // Synchronous lock: React state updates are async, so two fast clicks could
  // otherwise both pass the `submitting` check and create duplicates.
  const submittingRef = useRef(false);

  // Fresh form every time the modal opens.
  useEffect(() => {
    if (!open) return;
    submittingRef.current = false;
    setType('expense');
    setTitle('');
    setAmount('');
    setCurrency(defaultCurrency);
    setCategory('food');
    setDate(toISODate(new Date()));
    setErrors({});
    setFormError(null);
    setSubmitting(false);
  }, [open, defaultCurrency]);

  const categoryOptions = categoriesForType(type);

  const handleTypeChange = (nextType: TransactionType) => {
    if (submitting || nextType === type) return;
    setType(nextType);
    if (!isValidCategoryForType(nextType, category)) {
      setCategory(categoriesForType(nextType)[0].id);
    }
    setErrors((current) => ({ ...current, category: undefined }));
    setFormError(null);
  };

  const requestClose = () => {
    if (submitting) return;
    onClose();
  };

  const validate = (): { input: TransactionInput | null; nextErrors: FieldErrors } => {
    const nextErrors: FieldErrors = {};
    const cleanTitle = title.trim();
    const cleanAmount = amount.replace(/,/g, '').trim();
    const numericAmount = Number(cleanAmount);

    if (!cleanTitle) nextErrors.title = 'Give this transaction a short title.';
    else if (cleanTitle.length > 80) nextErrors.title = 'Keep the title under 80 characters.';

    if (!cleanAmount) {
      nextErrors.amount = 'Enter an amount.';
    } else if (!/^\d+(\.\d{1,2})?$/.test(cleanAmount) || !Number.isFinite(numericAmount)) {
      nextErrors.amount = 'Enter a valid amount, like 450 or 450.50.';
    } else if (numericAmount <= 0) {
      nextErrors.amount = 'Amount must be greater than zero.';
    } else if (numericAmount > MAX_AMOUNT) {
      nextErrors.amount = 'That amount is too large to record.';
    }

    if (!isValidCategoryForType(type, category)) {
      nextErrors.category = 'Pick a category for this transaction.';
    }

    const parsedDate = parseISODate(date);
    if (!date || Number.isNaN(parsedDate.getTime()) || toISODate(parsedDate) !== date) {
      nextErrors.date = 'Pick a valid date.';
    }

    if (Object.keys(nextErrors).length > 0) {
      return { input: null, nextErrors };
    }

    return {
      nextErrors,
      input: {
        title: cleanTitle,
        amount: Math.round(numericAmount * 100) / 100,
        type,
        category,
        currency,
        occurredOn: date,
      },
    };
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingRef.current) return;

    setFormError(null);
    const { input, nextErrors } = validate();
    setErrors(nextErrors);

    if (!input) {
      const order: FieldName[] = ['title', 'amount', 'category', 'date'];
      const firstInvalid = order.find((field) => nextErrors[field]);
      if (firstInvalid) {
        window.requestAnimationFrame(() => {
          document.getElementById(`txn-${firstInvalid}`)?.focus();
        });
      }
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      await onSubmit(input);
      onClose();
    } catch (error) {
      setFormError(
        errorMessage(error, 'We couldn’t add that transaction. Please try again.'),
      );
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <Modal open={open} onClose={requestClose} titleId="add-txn-title" className="txn-modal">
      <div className="modal-head">
        <div>
          <p className="eyebrow">New entry</p>
          <h2 id="add-txn-title">Add transaction</h2>
          <p className="modal-head__sub">
            Log money in or out — totals and charts update instantly.
          </p>
        </div>
        <button
          type="button"
          className="icon-btn"
          onClick={requestClose}
          aria-label="Close add transaction dialog"
          disabled={submitting}
        >
          <X size={19} aria-hidden="true" />
        </button>
      </div>

      <form className="txn-form" onSubmit={handleSubmit} noValidate>
        <div className="type-toggle" role="group" aria-label="Transaction type">
          <button
            type="button"
            className={`type-option type-option--expense${type === 'expense' ? ' is-active' : ''}`}
            aria-pressed={type === 'expense'}
            onClick={() => handleTypeChange('expense')}
            disabled={submitting}
          >
            <span className="type-option__icon" aria-hidden="true">
              <ArrowUpRight size={18} strokeWidth={2.3} />
            </span>
            <span className="type-option__text">
              <strong>Expense</strong>
              <small>Money out</small>
            </span>
          </button>
          <button
            type="button"
            className={`type-option type-option--income${type === 'income' ? ' is-active' : ''}`}
            aria-pressed={type === 'income'}
            onClick={() => handleTypeChange('income')}
            disabled={submitting}
          >
            <span className="type-option__icon" aria-hidden="true">
              <ArrowDownLeft size={18} strokeWidth={2.3} />
            </span>
            <span className="type-option__text">
              <strong>Income</strong>
              <small>Money in</small>
            </span>
          </button>
        </div>

        <div className="field">
          <label htmlFor="txn-title">Title</label>
          <input
            id="txn-title"
            className={`input${errors.title ? ' has-error' : ''}`}
            type="text"
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              if (errors.title) setErrors((current) => ({ ...current, title: undefined }));
            }}
            placeholder={type === 'income' ? 'e.g. Monthly salary' : 'e.g. Groceries, Metro recharge'}
            maxLength={80}
            autoComplete="off"
            aria-invalid={Boolean(errors.title)}
            aria-describedby={errors.title ? 'txn-title-error' : undefined}
            data-autofocus
          />
          {errors.title && (
            <p className="field-error" id="txn-title-error">
              {errors.title}
            </p>
          )}
        </div>

        <div className="field">
          <label htmlFor="txn-amount">Amount</label>
          <div className={`amount-group${errors.amount ? ' has-error' : ''}`}>
            <select
              id="txn-currency"
              className="amount-group__currency"
              aria-label="Transaction currency"
              value={currency}
              onChange={(event) => setCurrency(event.target.value as CurrencyCode)}
              disabled={submitting}
            >
              {CURRENCY_OPTIONS.map((option) => (
                <option key={option.code} value={option.code}>
                  {option.code}
                  {option.symbol !== option.code ? ` · ${option.symbol}` : ''}
                </option>
              ))}
            </select>
            <span className="amount-group__divider" aria-hidden="true" />
            <input
              id="txn-amount"
              className="amount-group__input"
              type="text"
              inputMode="decimal"
              value={amount}
              onChange={(event) => {
                setAmount(event.target.value.replace(/[^\d.,]/g, '').slice(0, 18));
                if (errors.amount) setErrors((current) => ({ ...current, amount: undefined }));
              }}
              placeholder="0.00"
              autoComplete="off"
              aria-invalid={Boolean(errors.amount)}
              aria-describedby={errors.amount ? 'txn-amount-error' : undefined}
            />
          </div>
          {errors.amount && (
            <p className="field-error" id="txn-amount-error">
              {errors.amount}
            </p>
          )}
        </div>

        <div className="field-row">
          <div className="field">
            <label htmlFor="txn-category">Category</label>
            <div className={`select-shell${errors.category ? ' has-error' : ''}`}>
              <select
                id="txn-category"
                value={category}
                onChange={(event) => {
                  setCategory(event.target.value as CategoryId);
                  if (errors.category) {
                    setErrors((current) => ({ ...current, category: undefined }));
                  }
                }}
                disabled={submitting}
                aria-invalid={Boolean(errors.category)}
              >
                {categoryOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
              <ChevronDown size={16} aria-hidden="true" />
            </div>
            {errors.category && <p className="field-error">{errors.category}</p>}
          </div>

          <div className="field">
            <label htmlFor="txn-date">Date</label>
            <input
              id="txn-date"
              className={`input input--date${errors.date ? ' has-error' : ''}`}
              type="date"
              value={date}
              onChange={(event) => {
                setDate(event.target.value);
                if (errors.date) setErrors((current) => ({ ...current, date: undefined }));
              }}
              min="2000-01-01"
              max="2100-12-31"
              aria-invalid={Boolean(errors.date)}
            />
            {errors.date && <p className="field-error">{errors.date}</p>}
          </div>
        </div>

        {formError && (
          <div className="form-alert form-alert--error" role="alert">
            <AlertCircle size={16} aria-hidden="true" />
            <span>{formError}</span>
          </div>
        )}

        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={requestClose}
            disabled={submitting}
          >
            Cancel
          </button>
          <button
            type="submit"
            className={`btn btn-primary txn-submit${type === 'income' ? ' txn-submit--income' : ''}`}
            disabled={submitting}
          >
            {submitting ? (
              <Loader2 size={17} className="spin" aria-hidden="true" />
            ) : type === 'income' ? (
              <ArrowDownLeft size={17} strokeWidth={2.4} aria-hidden="true" />
            ) : (
              <ArrowUpRight size={17} strokeWidth={2.4} aria-hidden="true" />
            )}
            {submitting
              ? 'Adding…'
              : type === 'income'
                ? 'Add income'
                : 'Add expense'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
