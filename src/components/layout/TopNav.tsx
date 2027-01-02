import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, ChevronDown, Loader2, LogOut, Plus, ShieldCheck } from 'lucide-react';
import { CURRENCIES, CURRENCY_OPTIONS } from '../../config/app';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { errorMessage, initials } from '../../lib/format';
import type { CurrencyCode } from '../../types';
import { Brand } from '../Brand';
import { ThemeToggle } from '../ThemeToggle';

interface TopNavProps {
  displayCurrency: CurrencyCode;
  onCurrencyChange: (currency: CurrencyCode) => void;
  onAddTransaction: () => void;
}

interface CurrencyMenuProps {
  value: CurrencyCode;
  onChange: (currency: CurrencyCode) => void;
}

function CurrencyMenu({ value, onChange }: CurrencyMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const activeMeta = CURRENCIES[value];

  useEffect(() => {
    if (!open) return undefined;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        rootRef.current?.querySelector<HTMLButtonElement>('.currency-btn')?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div className="currency-menu" ref={rootRef}>
      <button
        type="button"
        className="currency-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Display currency: ${activeMeta.name}. Change currency`}
        onClick={() => setOpen((current) => !current)}
      >
        {activeMeta.symbol !== 'AED' && (
          <span className="currency-btn__symbol" aria-hidden="true">
            {activeMeta.symbol}
          </span>
        )}
        <span className="currency-btn__code">{value}</span>
        <ChevronDown
          size={14}
          strokeWidth={2.4}
          aria-hidden="true"
          className={`currency-btn__chevron${open ? ' is-open' : ''}`}
        />
      </button>

      {open && (
        <div className="currency-popover" role="listbox" aria-label="Choose display currency">
          <p className="currency-popover__title">Show totals in</p>
          <div className="currency-popover__list">
            {CURRENCY_OPTIONS.map((currency) => {
              const selected = currency.code === value;
              return (
                <button
                  key={currency.code}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  className={`currency-option${selected ? ' is-selected' : ''}`}
                  onClick={() => {
                    onChange(currency.code);
                    setOpen(false);
                  }}
                >
                  <span className="currency-option__symbol" aria-hidden="true">
                    {currency.symbol}
                  </span>
                  <span className="currency-option__text">
                    <strong>{currency.code}</strong>
                    <small>{currency.name}</small>
                  </span>
                  {selected && <Check size={16} strokeWidth={2.6} aria-hidden="true" />}
                </button>
              );
            })}
          </div>
          <p className="currency-popover__note">Indicative rates · INR base</p>
        </div>
      )}
    </div>
  );
}

export function TopNav({ displayCurrency, onCurrencyChange, onAddTransaction }: TopNavProps) {
  const { user, signOut } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [loggingOut, setLoggingOut] = useState(false);

  if (!user) return null;

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await signOut();
      toast('Signed out. See you soon.', 'info');
      navigate('/login', { replace: true });
    } catch (error) {
      toast(errorMessage(error, 'We couldn’t sign you out. Please try again.'), 'error');
      setLoggingOut(false);
    }
  };

  return (
    <header className="topnav">
      <div className="topnav__inner container">
        <Brand to="/dashboard" />

        <nav className="topnav__links" aria-label="Dashboard sections">
          <a href="#overview">Overview</a>
          <a href="#analytics">Analytics</a>
          <a href="#transactions">Transactions</a>
        </nav>

        <div className="topnav__actions">
          <CurrencyMenu value={displayCurrency} onChange={onCurrencyChange} />

          <ThemeToggle />

          {user.isAdmin && (
            <Link
              to="/admin"
              className="icon-btn admin-link"
              aria-label="Usage admin (owner only)"
              title="Usage admin (owner only)"
            >
              <ShieldCheck size={18} strokeWidth={2.1} aria-hidden="true" />
            </Link>
          )}

          <button
            type="button"
            className="btn btn-primary btn-nav"
            onClick={onAddTransaction}
          >
            <Plus size={17} strokeWidth={2.5} aria-hidden="true" />
            <span className="btn-nav__label">Add transaction</span>
            <span className="btn-nav__short" aria-hidden="true">
              Add
            </span>
          </button>

          <span
            className="avatar"
            title={`${user.fullName} · ${user.email}`}
            aria-label={`Signed in as ${user.fullName}`}
          >
            {initials(user.fullName)}
          </span>

          <button
            type="button"
            className="logout-btn"
            onClick={handleLogout}
            disabled={loggingOut}
            aria-label="Log out"
          >
            {loggingOut ? (
              <Loader2 size={17} className="spin" aria-hidden="true" />
            ) : (
              <LogOut size={17} strokeWidth={2.1} aria-hidden="true" />
            )}
            <span className="logout-btn__label">{loggingOut ? 'Signing out…' : 'Logout'}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
