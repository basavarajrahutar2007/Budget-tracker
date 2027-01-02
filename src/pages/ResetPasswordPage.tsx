import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
} from 'lucide-react';
import { Brand } from '../components/Brand';
import { ThemeToggle } from '../components/ThemeToggle';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../lib/format';

type ResetStatus = 'working' | 'ready' | 'error' | 'done';

interface ResetErrors {
  password?: string;
  confirm?: string;
}

export function ResetPasswordPage() {
  const location = useLocation();
  const { completeAuthRedirect, updatePassword, signOut } = useAuth();

  const [status, setStatus] = useState<ResetStatus>('working');
  const [loadError, setLoadError] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<ResetErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  useEffect(() => {
    let active = true;

    (async () => {
      try {
        const user = await completeAuthRedirect(location.search, location.hash);
        if (!active) return;
        if (user) {
          setStatus('ready');
        } else {
          setStatus('error');
          setLoadError(
            'This reset link is invalid or has expired. Request a fresh one and try again.',
          );
        }
      } catch (error) {
        if (!active) return;
        setStatus('error');
        setLoadError(
          errorMessage(
            error,
            'This reset link is invalid or has expired. Please request a new one.',
          ),
        );
      }
    })();

    return () => {
      active = false;
    };
  }, [completeAuthRedirect, location.hash, location.search]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingRef.current) return;

    setFormError(null);
    const nextErrors: ResetErrors = {};
    if (password.length < 8) {
      nextErrors.password = 'Use at least 8 characters for your new password.';
    } else if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      nextErrors.password = 'Include at least one letter and one number.';
    }
    if (!confirm) {
      nextErrors.confirm = 'Re-enter your new password.';
    } else if (confirm !== password) {
      nextErrors.confirm = 'Those passwords don’t match yet.';
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    submittingRef.current = true;
    setSubmitting(true);
    try {
      await updatePassword(password);
      try {
        await signOut();
      } catch {
        // The password is already changed; clearing the local session is best-effort.
      }
      setStatus('done');
    } catch (error) {
      setFormError(
        errorMessage(error, 'We couldn’t update your password. Please try again.'),
      );
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div className="callback-page">
      <div className="callback-page__rings" aria-hidden="true" />
      <header className="callback-page__top">
        <Brand to="/login" />
        <ThemeToggle />
      </header>

      <main className="callback-card callback-card--wide card" aria-live="polite">
        {status === 'working' && (
          <>
            <span className="callback-card__icon callback-card__icon--working" aria-hidden="true">
              <Loader2 size={26} className="spin" />
            </span>
            <p className="eyebrow">Just a moment</p>
            <h1>Checking your reset link…</h1>
            <p className="callback-card__text">Hang tight while we verify it’s really you.</p>
          </>
        )}

        {status === 'error' && (
          <>
            <span className="callback-card__icon callback-card__icon--error" aria-hidden="true">
              <AlertCircle size={28} strokeWidth={2} />
            </span>
            <p className="eyebrow">Reset link problem</p>
            <h1>This link didn’t work.</h1>
            <p className="callback-card__text">{loadError}</p>
            <div className="callback-card__actions">
              <Link to="/login?mode=forgot" className="btn btn-primary btn-block">
                Request a new link
              </Link>
              <Link to="/login" className="btn btn-outline btn-block">
                <ArrowLeft size={16} aria-hidden="true" />
                Back to sign in
              </Link>
            </div>
          </>
        )}

        {status === 'done' && (
          <>
            <span className="callback-card__icon callback-card__icon--success" aria-hidden="true">
              <CheckCircle2 size={28} strokeWidth={2} />
            </span>
            <p className="eyebrow">All updated</p>
            <h1>Password changed.</h1>
            <p className="callback-card__text">
              Your new password is ready. Sign in with it and pick up where you left off.
            </p>
            <div className="callback-card__actions">
              <Link to="/login" className="btn btn-primary btn-block">
                Sign in with new password
              </Link>
            </div>
          </>
        )}

        {status === 'ready' && (
          <>
            <div className="callback-card__head">
              <span className="callback-card__icon callback-card__icon--working" aria-hidden="true">
                <Lock size={24} strokeWidth={2} />
              </span>
              <div>
                <p className="eyebrow">Choose a new password</p>
                <h1>Make it a good one.</h1>
                <p className="callback-card__text callback-card__text--left">
                  Pick something you haven’t used before. At least 8 characters, with a
                  letter and a number.
                </p>
              </div>
            </div>

            {formError && (
              <div className="form-alert form-alert--error" role="alert">
                <AlertCircle size={16} aria-hidden="true" />
                <div className="form-alert__body">
                  <span>{formError}</span>
                </div>
              </div>
            )}

            <form className="auth-form" onSubmit={handleSubmit} noValidate>
              <div className="field">
                <label htmlFor="reset-password">New password</label>
                <div className={`input-shell${errors.password ? ' has-error' : ''}`}>
                  <Lock size={17} strokeWidth={2} aria-hidden="true" />
                  <input
                    id="reset-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      if (errors.password) {
                        setErrors((current) => ({ ...current, password: undefined }));
                      }
                    }}
                    placeholder="At least 8 characters"
                    autoComplete="new-password"
                    aria-invalid={Boolean(errors.password)}
                    aria-describedby={errors.password ? 'reset-password-error' : undefined}
                  />
                  <button
                    type="button"
                    className="input-shell__toggle"
                    onClick={() => setShowPassword((current) => !current)}
                    aria-label={showPassword ? 'Hide passwords' : 'Show passwords'}
                    aria-pressed={showPassword}
                  >
                    {showPassword ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
                  </button>
                </div>
                {errors.password && (
                  <p className="field-error" id="reset-password-error">
                    {errors.password}
                  </p>
                )}
              </div>

              <div className="field">
                <label htmlFor="reset-confirm">Confirm new password</label>
                <div className={`input-shell${errors.confirm ? ' has-error' : ''}`}>
                  <Lock size={17} strokeWidth={2} aria-hidden="true" />
                  <input
                    id="reset-confirm"
                    type={showPassword ? 'text' : 'password'}
                    value={confirm}
                    onChange={(event) => {
                      setConfirm(event.target.value);
                      if (errors.confirm) {
                        setErrors((current) => ({ ...current, confirm: undefined }));
                      }
                    }}
                    placeholder="Type it once more"
                    autoComplete="new-password"
                    aria-invalid={Boolean(errors.confirm)}
                    aria-describedby={errors.confirm ? 'reset-confirm-error' : undefined}
                  />
                </div>
                {errors.confirm && (
                  <p className="field-error" id="reset-confirm-error">
                    {errors.confirm}
                  </p>
                )}
              </div>

              <button
                type="submit"
                className="btn btn-primary btn-lg btn-block"
                disabled={submitting}
              >
                {submitting ? <Loader2 size={18} className="spin" aria-hidden="true" /> : null}
                {submitting ? 'Updating password…' : 'Update password'}
              </button>
            </form>
          </>
        )}
      </main>

      <p className="callback-page__foot">
        Private by design · Only you can see your transactions
      </p>
    </div>
  );
}
