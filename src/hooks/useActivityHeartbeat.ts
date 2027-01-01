import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { backend } from '../lib/data';
import { createSessionId, getVisitorId } from '../lib/visitor';

/**
 * Privacy-first usage tracking.
 *
 * Sends a tiny heartbeat while the tab is visible: a random visitor id,
 * a per-page-load session id, route path, visible seconds, and (server-side)
 * the signed-in user id. No financial data, keystrokes, or page contents are
 * ever included. The backend adapter decides where those heartbeats land.
 */
export function useActivityHeartbeat(): void {
  const { user, loading } = useAuth();
  const location = useLocation();

  const sessionIdRef = useRef<string>('');
  if (!sessionIdRef.current) sessionIdRef.current = createSessionId();

  const visitorIdRef = useRef<string>('');
  if (!visitorIdRef.current) visitorIdRef.current = getVisitorId();

  const pathRef = useRef(location.pathname);
  const userRef = useRef(user);
  pathRef.current = location.pathname;
  userRef.current = user;

  // Visible-time heartbeat + session lifecycle.
  useEffect(() => {
    let disposed = false;
    let lastTick = Date.now();

    const send = (seconds: number, path: string) => {
      if (disposed) return;
      backend.usage
        .heartbeat({
          sessionId: sessionIdRef.current,
          visitorId: visitorIdRef.current,
          seconds,
          path,
          userAgent: navigator.userAgent,
          user: userRef.current,
        })
        .catch(() => {
          // Usage tracking must never interrupt the budgeting experience.
        });
    };

    // Register the visit immediately so active visitors show up in admin.
    send(0, pathRef.current);

    const interval = window.setInterval(() => {
      const now = Date.now();
      const elapsedSeconds = (now - lastTick) / 1000;
      lastTick = now;
      if (document.visibilityState !== 'visible') return;
      send(Math.max(0, Math.min(30, Math.round(elapsedSeconds))), pathRef.current);
    }, 15_000);

    const handleVisibility = () => {
      const now = Date.now();
      if (document.visibilityState === 'visible') {
        lastTick = now;
        send(0, pathRef.current);
      } else {
        const seconds = Math.max(0, Math.min(30, Math.round((now - lastTick) / 1000)));
        send(seconds, pathRef.current);
        lastTick = now;
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      disposed = true;
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // On route changes or after auth resolves, associate the session with the
  // user (server-side) without adding any time.
  useEffect(() => {
    if (loading) return;
    backend.usage
      .heartbeat({
        sessionId: sessionIdRef.current,
        visitorId: visitorIdRef.current,
        seconds: 0,
        path: location.pathname,
        userAgent: navigator.userAgent,
        user: userRef.current,
      })
      .catch(() => {
        // Silent by design.
      });
  }, [location.pathname, user?.id, loading]);
}
