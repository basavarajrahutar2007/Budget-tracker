import { Link } from 'react-router-dom';
import { APP_CONFIG } from '../config/app';

interface BrandProps {
  /** When set, the brand becomes a router link. */
  to?: string;
  /** Hide the wordmark and show only the rupee mark. */
  compact?: boolean;
  /** Light wordmark for dark / green surfaces. */
  light?: boolean;
}

export function Brand({ to, compact = false, light = false }: BrandProps) {
  const content = (
    <>
      <span className="brand__mark" aria-hidden="true">
        <span className="brand__rupee">₹</span>
        <span className="brand__spark" />
      </span>
      {!compact && (
        <span className="brand__word-wrap">
          <span className="brand__word">{APP_CONFIG.name}</span>
          <span className="brand__dot" aria-hidden="true" />
        </span>
      )}
    </>
  );

  const className = `brand${light ? ' brand--light' : ''}`;

  if (to) {
    return (
      <Link to={to} className={className} aria-label={`${APP_CONFIG.name} — dashboard`}>
        {content}
      </Link>
    );
  }

  return <span className={className}>{content}</span>;
}
