import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2 } from 'lucide-react';
import { Brand } from '../components/Brand';
import { ThemeToggle } from '../components/ThemeToggle';
import { APP_CONFIG } from '../config/app';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../lib/format';

type CallbackStatus = 'working' | 'success' | 'error';

export function AuthCallbackPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { completeAuthRedirect } = useAuth();

  const [status, setStatus] = useState<CallbackStatus>('working');
  const [message, setMessage] = useState('');
  const [name, setName] = useState('');

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;

    (async () => {
      try {
        const user = await completeAuthRedirect(location.search, location.hash);
        if (!active) return;

        if (user) {
          setName(user.fullName);
          setStatus('success');
          timer = setTimeout(() => {
            if (active) navigate('/dashboard', { replace: true });
          }, 1000);
        } else {
          setStatus('error');
          setMessage(
            'This verification link is invalid or has expired. Sign in, or create an account to get a fresh link.',
          );
        }
      } catch (error) {
        if (!active) return;
        setStatus('error');
        setMessage(
          errorMessage(
            error,
            'We couldn’t verify that link. It may have expired — please request a new one.',
          ),
        );
      }
    })();

    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [completeAuthRedirect, location.hash, location.search, navigate]);

  return (
    <div className="callback-page">
      <div className="callback-page__rings" aria-hidden="true" />
      <header className="callback-page__top">
        <Brand to="/login" />
        <ThemeToggle />
      </header>

      <main className="callback-card card" aria-live="polite">
        {status === 'working' && (
          <>
            <span className="callback-card__icon callback-card__icon--working" aria-hidden="true">
              <Loader2 size={26} className="spin" />
            </span>
            <p className="eyebrow">Just a moment</p>
            <h1>Verifying your email…</h1>
            <p className="callback-card__text">
              We’re checking that secure link and setting up your private dashboard.
            </p>
          </>
        )}

        {status === 'success' && (
          <>
            <span className="callback-card__icon callback-card__icon--success" aria-hidden="true">
              <CheckCircle2 size={28} strokeWidth={2} />
            </span>
            <p className="eyebrow">Email verified</p>
            <h1>{name ? `You’re in, ${name.split(' ')[0]}!` : 'You’re all set!'}</h1>
            <p className="callback-card__text">
              Your email is confirmed. Taking you to your {APP_CONFIG.name} dashboard now…
            </p>
            <div className="callback-card__progress" aria-hidden="true">
              <span />
            </div>
          </>
        )}

        {status === 'error' && (
          <>
            <span className="callback-card__icon callback-card__icon--error" aria-hidden="true">
              <AlertCircle size={28} strokeWidth={2} />
            </span>
            <p className="eyebrow">Link not verified</p>
            <h1>That link didn’t work.</h1>
            <p className="callback-card__text">{message}</p>
            <div className="callback-card__actions">
              <Link to="/login" className="btn btn-primary btn-block">
                <ArrowLeft size={16} aria-hidden="true" />
                Back to sign in
              </Link>
              <Link to="/login?mode=signup" className="btn btn-outline btn-block">
                Create an account
              </Link>
            </div>
          </>
        )}
      </main>

      <p className="callback-page__foot">
        Private by design · Only you can see your transactions
      </p>
    </div>
  );
}
