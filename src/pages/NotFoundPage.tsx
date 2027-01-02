import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Brand } from '../components/Brand';
import { ThemeToggle } from '../components/ThemeToggle';
import { APP_CONFIG } from '../config/app';
import { useAuth } from '../context/AuthContext';

export function NotFoundPage() {
  const { user, loading } = useAuth();
  const destination = !loading && user ? '/dashboard' : '/login';

  return (
    <div className="callback-page">
      <div className="callback-page__rings" aria-hidden="true" />
      <header className="callback-page__top">
        <Brand to="/login" />
        <ThemeToggle />
      </header>
      <main className="callback-card card">
        <p className="not-found__code">404</p>
        <h1>This page took a detour.</h1>
        <p className="callback-card__text">
          The page you’re looking for doesn’t exist in {APP_CONFIG.name}. Your money is
          still exactly where you left it.
        </p>
        <div className="callback-card__actions">
          <Link to={destination} className="btn btn-primary btn-block">
            <ArrowLeft size={16} aria-hidden="true" />
            {user ? 'Back to dashboard' : 'Back to sign in'}
          </Link>
        </div>
      </main>
      <p className="callback-page__foot">{APP_CONFIG.tagline}</p>
    </div>
  );
}
