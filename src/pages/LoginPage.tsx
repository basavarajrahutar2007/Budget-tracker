import { useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Sparkles,
  User,
} from 'lucide-react';
import { APP_CONFIG, DEMO_CREDENTIALS } from '../config/app';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { AppError, type AppErrorCode } from '../lib/data/errors';
import { errorMessage, firstName } from '../lib/format';
import { Brand } from '../components/Brand';

type AuthMode = 'signin' | 'signup' | 'forgot' | 'verify';

interface FieldErrors {
  fullName?: string;
  email?: string;
  password?: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const PREVIEW_BARS = [
  { income: 58, expense: 34 },
  { income: 66, expense: 42 },
  { income: 52, expense: 48 },
  { income: 74, expense: 38 },
  { income: 82, expense: 46 },
  { income: 92, expense: 52 },
];

export function LoginPage() {
  const [searchParams] = useSearchParams();
  const { signIn, signUp, resendVerification, requestPasswordReset, mode: backendMode } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [mode, setMode] = useState<AuthMode>(() => {
    // Deep links: /login?mode=signup (from the verification error page) and
    // /login?mode=forgot (from the reset-link error page).
    const requested = searchParams.get('mode');
    return requested === 'signup' || requested === 'forgot' ? requested : 'signin';
  });
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<AppErrorCode | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [resending, setResending] = useState(false);
  // Synchronous lock so double-clicks can't fire two auth requests.
  const actionLockRef = useRef(false);
  const [resendNote, setResendNote] = useState<string | null>(null);

  const [verifyEmail, setVerifyEmail] = useState('');
  const [verifyMessage, setVerifyMessage] = useState('');
  const [resetSent, setResetSent] = useState(false);

  const isMock = backendMode === 'mock';
  const busy = submitting || demoLoading;

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setFieldErrors({});
    setError(null);
    setErrorCode(null);
    setResendNote(null);
    setPassword('');
    setShowPassword(false);
    if (next !== 'forgot') setResetSent(false);
    if (next !== 'verify') setVerifyMessage('');
  };

  const validateEmail = (value: string): string | undefined => {
    if (!value.trim()) return 'Enter your email address.';
    if (!EMAIL_RE.test(value.trim())) return 'That email doesn’t look right. Check for typos.';
    return undefined;
  };

  const handleResendVerification = async (targetEmail: string) => {
    const emailProblem = validateEmail(targetEmail);
    if (emailProblem) {
      setFieldErrors({ email: emailProblem });
      return;
    }
    setResending(true);
    setResendNote(null);
    setError(null);
    setErrorCode(null);
    try {
      await resendVerification(targetEmail.trim());
      setResendNote('Verification email sent. Check your inbox (and spam folder).');
      toast('Verification email sent', 'success');
    } catch (err) {
      setError(errorMessage(err, 'We couldn’t resend that email. Please try again shortly.'));
    } finally {
      setResending(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (actionLockRef.current) return;

    setError(null);
    setErrorCode(null);
    setResendNote(null);

    const nextErrors: FieldErrors = {};
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = fullName.trim();

    if (mode === 'signup' && cleanName.length < 2) {
      nextErrors.fullName = 'Tell us what to call you (at least 2 characters).';
    }
    if (mode !== 'verify') {
      const emailProblem = validateEmail(cleanEmail);
      if (emailProblem) nextErrors.email = emailProblem;
    }
    if (mode === 'signin' && !password) {
      nextErrors.password = 'Enter your password.';
    }
    if (mode === 'signup') {
      if (!password) nextErrors.password = 'Create a password.';
      else if (password.length < 8) nextErrors.password = 'Use at least 8 characters.';
      else if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
        nextErrors.password = 'Include at least one letter and one number.';
      }
    }

    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    actionLockRef.current = true;
    setSubmitting(true);
    try {
      if (mode === 'signin') {
        const user = await signIn(cleanEmail, password);
        toast(`Welcome back, ${firstName(user.fullName)}!`, 'success');
        navigate('/dashboard', { replace: true });
        return;
      }

      if (mode === 'signup') {
        const result = await signUp(cleanName, cleanEmail, password);
        if (result.needsVerification) {
          setVerifyEmail(cleanEmail);
          setVerifyMessage(
            result.message ??
              'We sent a verification link to your inbox. Click it to activate your account.',
          );
          setEmail(cleanEmail);
          setPassword('');
          setMode('verify');
          return;
        }
        if (result.user) {
          toast(`Welcome to ${APP_CONFIG.name}, ${firstName(result.user.fullName)}!`, 'success');
          navigate('/dashboard', { replace: true });
          return;
        }
        setVerifyEmail(cleanEmail);
        setVerifyMessage('Check your inbox for a verification link to finish creating your account.');
        setMode('verify');
        return;
      }

      if (mode === 'forgot') {
        await requestPasswordReset(cleanEmail);
        setResetSent(true);
        return;
      }
    } catch (err) {
      if (err instanceof AppError) {
        setError(err.message);
        setErrorCode(err.code);
      } else {
        setError(errorMessage(err, 'Something went wrong. Please try again.'));
      }
    } finally {
      actionLockRef.current = false;
      setSubmitting(false);
    }
  };

  const handleDemo = async () => {
    if (actionLockRef.current) return;
    actionLockRef.current = true;
    setDemoLoading(true);
    setError(null);
    setErrorCode(null);
    try {
      const user = await signIn(DEMO_CREDENTIALS.email, DEMO_CREDENTIALS.password);
      toast(`Welcome to the demo, ${firstName(user.fullName)}!`, 'success');
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(errorMessage(err, 'We couldn’t open the demo right now. Please try again.'));
    } finally {
      actionLockRef.current = false;
      setDemoLoading(false);
    }
  };

  const handleModeSwitch = () => {
    switchMode(mode === 'signin' ? 'signup' : 'signin');
  };

  return (
    <div className="auth-layout">
      {/* ── Brand showcase (desktop) ─────────────────────────── */}
      <aside className="auth-showcase" aria-label={`About ${APP_CONFIG.name}`}>
        <div className="auth-showcase__rings" aria-hidden="true" />
        <div className="auth-showcase__top">
          <Brand light />
        </div>

        <div className="auth-showcase__body">
          <p className="auth-showcase__eyebrow">
            <span aria-hidden="true" />
            Built for students &amp; young professionals
          </p>
          <h1>
            Money,
            <br />
            <em>made clear.</em>
          </h1>
          <p className="auth-showcase__text">
            Track every rupee in seconds, see exactly where it goes, and keep more
            of it — without a spreadsheet in sight.
          </p>

          <div className="auth-preview" aria-hidden="true">
            <div className="auth-preview__top">
              <span>Monthly savings</span>
              <span className="auth-preview__chip">+18%</span>
            </div>
            <div className="auth-preview__amount">₹24,680</div>
            <div className="auth-preview__chart">
              {PREVIEW_BARS.map((bar, index) => (
                <div className="auth-preview__group" key={index}>
                  <span
                    className="auth-preview__bar auth-preview__bar--income"
                    style={{ height: `${bar.income}%` }}
                  />
                  <span
                    className="auth-preview__bar auth-preview__bar--expense"
                    style={{ height: `${bar.expense}%` }}
                  />
                </div>
              ))}
            </div>
            <div className="auth-preview__legend">
              <span>
                <i className="dot dot--mint" /> Income
              </span>
              <span>
                <i className="dot dot--amber" /> Expenses
              </span>
            </div>
          </div>

          <ul className="auth-points">
            <li>
              <CheckCircle2 size={17} strokeWidth={2.2} aria-hidden="true" />
              Auto-updating totals
            </li>
            <li>
              <CheckCircle2 size={17} strokeWidth={2.2} aria-hidden="true" />
              Category charts that make sense
            </li>
            <li>
              <CheckCircle2 size={17} strokeWidth={2.2} aria-hidden="true" />
              Private by design
            </li>
          </ul>
        </div>

        <p className="auth-showcase__foot">
          <Lock size={14} strokeWidth={2.1} aria-hidden="true" />
          Only you can see your transactions. Always.
        </p>
      </aside>

      {/* ── Auth panel ───────────────────────────────────────── */}
      <main className="auth-panel">
        <div className="auth-mobile-top">
          <Brand />
          <Link to="/admin" className="text-link" target="_blank" rel="noreferrer">
            Usage admin <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </div>

        <div className="auth-panel__top">
          {isMock ? (
            <span className="mode-pill">
              <span className="mode-pill__dot" aria-hidden="true" />
              Demo mode · saved in this browser
            </span>
          ) : (
            <span className="mode-pill mode-pill--live">
              <span className="mode-pill__dot" aria-hidden="true" />
              Secure · powered by Supabase
            </span>
          )}
          <Link to="/admin" className="text-link auth-panel__admin" target="_blank" rel="noreferrer">
            Usage admin <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </div>

        <div className="auth-card">
          {mode === 'verify' ? (
            <div className="auth-verify">
              <span className="auth-verify__icon" aria-hidden="true">
                <Mail size={26} strokeWidth={1.9} />
              </span>
              <p className="eyebrow">One last step</p>
              <h2>Check your inbox.</h2>
              <p className="auth-verify__text">
                We sent a verification link to <strong>{verifyEmail}</strong>. Click it to
                activate your account, then come back and sign in.
              </p>
              {verifyMessage && <p className="auth-verify__note">{verifyMessage}</p>}

              {resendNote && (
                <div className="form-alert form-alert--success" role="status">
                  <CheckCircle2 size={16} aria-hidden="true" />
                  <div className="form-alert__body">
                    <span>{resendNote}</span>
                  </div>
                </div>
              )}
              {error && (
                <div className="form-alert form-alert--error" role="alert">
                  <AlertCircle size={16} aria-hidden="true" />
                  <div className="form-alert__body">
                    <span>{error}</span>
                  </div>
                </div>
              )}

              <div className="auth-verify__actions">
                <button
                  type="button"
                  className="btn btn-outline btn-block"
                  onClick={() => handleResendVerification(verifyEmail)}
                  disabled={resending}
                >
                  {resending ? (
                    <Loader2 size={16} className="spin" aria-hidden="true" />
                  ) : (
                    <Mail size={16} aria-hidden="true" />
                  )}
                  {resending ? 'Sending…' : 'Resend verification email'}
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-block"
                  onClick={() => switchMode('signin')}
                >
                  Back to sign in
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              </div>
              <button
                type="button"
                className="auth-link-btn"
                onClick={() => {
                  setEmail(verifyEmail);
                  switchMode('signup');
                }}
              >
                Used a different email? Start again
              </button>
            </div>
          ) : mode === 'forgot' && resetSent ? (
            <div className="auth-verify">
              <span className="auth-verify__icon auth-verify__icon--green" aria-hidden="true">
                <CheckCircle2 size={27} strokeWidth={1.9} />
              </span>
              <p className="eyebrow">Link on its way</p>
              <h2>Check your email.</h2>
              <p className="auth-verify__text">
                If an account exists for <strong>{email.trim().toLowerCase()}</strong>, a
                secure password reset link is on its way. It expires shortly, so use it soon.
              </p>
              {isMock && (
                <p className="auth-verify__note">
                  Demo mode doesn’t send real emails. Sign in with the demo account or create
                  a local account instead.
                </p>
              )}
              <div className="auth-verify__actions">
                <button
                  type="button"
                  className="btn btn-primary btn-block"
                  onClick={() => switchMode('signin')}
                >
                  Back to sign in
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              </div>
              <button
                type="button"
                className="auth-link-btn"
                onClick={() => setResetSent(false)}
              >
                Use a different email
              </button>
            </div>
          ) : (
            <>
              <div className="auth-card__head">
                <p className="eyebrow">
                  {mode === 'signin' && 'Welcome back'}
                  {mode === 'signup' && 'Create your account'}
                  {mode === 'forgot' && 'Forgot password'}
                </p>
                <h2>
                  {mode === 'signin' && `Sign in to ${APP_CONFIG.name}.`}
                  {mode === 'signup' && 'Start seeing your money clearly.'}
                  {mode === 'forgot' && 'Reset your password.'}
                </h2>
                <p className="auth-card__sub">
                  {mode === 'signin' &&
                    'Pick up right where your money left off. Your dashboard is waiting.'}
                  {mode === 'signup' &&
                    'One account, your own private ledger. No spreadsheets, no noise.'}
                  {mode === 'forgot' &&
                    'Enter your email and we’ll send you a secure link to choose a new password.'}
                </p>
              </div>

              {error && (
                <div className="form-alert form-alert--error" role="alert">
                  <AlertCircle size={16} aria-hidden="true" />
                  <div className="form-alert__body">
                    <span>{error}</span>
                    {errorCode === 'email_unverified' && (
                      <button
                        type="button"
                        className="form-alert__action"
                        onClick={() => handleResendVerification(email)}
                        disabled={resending}
                      >
                        {resending ? 'Sending…' : 'Resend verification email'}
                      </button>
                    )}
                  </div>
                </div>
              )}

              {resendNote && (
                <div className="form-alert form-alert--success" role="status">
                  <CheckCircle2 size={16} aria-hidden="true" />
                  <div className="form-alert__body">
                    <span>{resendNote}</span>
                  </div>
                </div>
              )}

              <form className="auth-form" onSubmit={handleSubmit} noValidate>
                {mode === 'signup' && (
                  <div className="field">
                    <label htmlFor="auth-fullname">Full name</label>
                    <div className={`input-shell${fieldErrors.fullName ? ' has-error' : ''}`}>
                      <User size={17} strokeWidth={2} aria-hidden="true" />
                      <input
                        id="auth-fullname"
                        type="text"
                        value={fullName}
                        onChange={(event) => {
                          setFullName(event.target.value);
                          if (fieldErrors.fullName) {
                            setFieldErrors((current) => ({ ...current, fullName: undefined }));
                          }
                        }}
                        placeholder="Aarav Sharma"
                        autoComplete="name"
                        maxLength={80}
                        aria-invalid={Boolean(fieldErrors.fullName)}
                        aria-describedby={fieldErrors.fullName ? 'auth-fullname-error' : undefined}
                      />
                    </div>
                    {fieldErrors.fullName && (
                      <p className="field-error" id="auth-fullname-error">
                        {fieldErrors.fullName}
                      </p>
                    )}
                  </div>
                )}

                <div className="field">
                  <label htmlFor="auth-email">Email address</label>
                  <div className={`input-shell${fieldErrors.email ? ' has-error' : ''}`}>
                    <Mail size={17} strokeWidth={2} aria-hidden="true" />
                    <input
                      id="auth-email"
                      type="email"
                      value={email}
                      onChange={(event) => {
                        setEmail(event.target.value);
                        if (fieldErrors.email) {
                          setFieldErrors((current) => ({ ...current, email: undefined }));
                        }
                      }}
                      placeholder="you@example.com"
                      autoComplete="email"
                      inputMode="email"
                      autoCapitalize="none"
                      spellCheck={false}
                      aria-invalid={Boolean(fieldErrors.email)}
                      aria-describedby={fieldErrors.email ? 'auth-email-error' : undefined}
                    />
                  </div>
                  {fieldErrors.email && (
                    <p className="field-error" id="auth-email-error">
                      {fieldErrors.email}
                    </p>
                  )}
                </div>

                {mode !== 'forgot' && (
                  <div className="field">
                    <div className="field__label-row">
                      <label htmlFor="auth-password">Password</label>
                      {mode === 'signin' && (
                        <button
                          type="button"
                          className="auth-inline-link"
                          onClick={() => switchMode('forgot')}
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className={`input-shell${fieldErrors.password ? ' has-error' : ''}`}>
                      <Lock size={17} strokeWidth={2} aria-hidden="true" />
                      <input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(event) => {
                          setPassword(event.target.value);
                          if (fieldErrors.password) {
                            setFieldErrors((current) => ({ ...current, password: undefined }));
                          }
                        }}
                        placeholder={mode === 'signup' ? 'At least 8 characters' : 'Your password'}
                        autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                        aria-invalid={Boolean(fieldErrors.password)}
                        aria-describedby={
                          fieldErrors.password
                            ? 'auth-password-error'
                            : mode === 'signup'
                              ? 'auth-password-hint'
                              : undefined
                        }
                      />
                      <button
                        type="button"
                        className="input-shell__toggle"
                        onClick={() => setShowPassword((current) => !current)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        aria-pressed={showPassword}
                      >
                        {showPassword ? (
                          <EyeOff size={17} aria-hidden="true" />
                        ) : (
                          <Eye size={17} aria-hidden="true" />
                        )}
                      </button>
                    </div>
                    {fieldErrors.password && (
                      <p className="field-error" id="auth-password-error">
                        {fieldErrors.password}
                      </p>
                    )}
                    {mode === 'signup' && !fieldErrors.password && (
                      <p className="field-hint" id="auth-password-hint">
                        At least 8 characters, including a letter and a number.
                      </p>
                    )}
                  </div>
                )}

                <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={busy}>
                  {submitting ? (
                    <Loader2 size={18} className="spin" aria-hidden="true" />
                  ) : null}
                  {submitting
                    ? mode === 'signin'
                      ? 'Signing in…'
                      : mode === 'signup'
                        ? 'Creating account…'
                        : 'Sending link…'
                    : mode === 'signin'
                      ? 'Sign in'
                      : mode === 'signup'
                        ? 'Create my account'
                        : 'Send reset link'}
                  {!submitting && <ArrowRight size={17} strokeWidth={2.3} aria-hidden="true" />}
                </button>
              </form>

              {mode === 'signup' && (
                <p className="auth-consent">
                  By creating an account you agree to keep your money yours. We’ll send a
                  one-time verification link to confirm your email.
                </p>
              )}

              {mode === 'signin' && isMock && (
                <div className="demo-callout">
                  <div className="demo-callout__head">
                    <span className="demo-callout__icon" aria-hidden="true">
                      <Sparkles size={17} strokeWidth={2.1} />
                    </span>
                    <div>
                      <strong>Just want a look?</strong>
                      <p>Open the seeded demo dashboard in one click.</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-demo btn-block"
                    onClick={handleDemo}
                    disabled={busy}
                  >
                    {demoLoading ? (
                      <Loader2 size={17} className="spin" aria-hidden="true" />
                    ) : (
                      <Sparkles size={16} strokeWidth={2.1} aria-hidden="true" />
                    )}
                    {demoLoading ? 'Opening demo…' : 'Explore the demo dashboard'}
                    {!demoLoading && <ArrowRight size={16} aria-hidden="true" />}
                  </button>
                  <p className="demo-callout__hint">
                    Demo login: <code>{DEMO_CREDENTIALS.email}</code> ·{' '}
                    <code>{DEMO_CREDENTIALS.password}</code>
                  </p>
                </div>
              )}

              <p className="auth-switch">
                {mode === 'signin' ? (
                  <>
                    New to {APP_CONFIG.name}?{' '}
                    <button type="button" className="auth-inline-link" onClick={handleModeSwitch}>
                      Create an account
                    </button>
                  </>
                ) : mode === 'signup' ? (
                  <>
                    Already have an account?{' '}
                    <button type="button" className="auth-inline-link" onClick={handleModeSwitch}>
                      Sign in
                    </button>
                  </>
                ) : (
                  <>
                    Remembered it?{' '}
                    <button
                      type="button"
                      className="auth-inline-link"
                      onClick={() => switchMode('signin')}
                    >
                      Back to sign in
                    </button>
                  </>
                )}
              </p>
            </>
          )}
        </div>

        <p className="auth-panel__foot">
          <Link to="/admin" target="_blank" rel="noreferrer">
            Admin portal
          </Link>
          <span aria-hidden="true">·</span>
          <span>{APP_CONFIG.name} keeps your transactions private</span>
        </p>
      </main>
    </div>
  );
}
