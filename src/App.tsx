import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { Brand } from './components/Brand';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { useActivityHeartbeat } from './hooks/useActivityHeartbeat';
import { AdminPage } from './pages/AdminPage';
import { AuthCallbackPage } from './pages/AuthCallbackPage';
import { DashboardPage } from './pages/DashboardPage';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';

/** Invisible: sends privacy-first usage heartbeats on every route (incl. /admin). */
function ActivityTracker() {
  useActivityHeartbeat();
  return null;
}

function FullPageLoader() {
  return (
    <div className="page-loader" role="status" aria-live="polite">
      <Brand />
      <div className="page-loader__bar" aria-hidden="true">
        <span />
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  );
}

/** Only signed-in (and verified) users may enter the dashboard. */
function ProtectedRoute() {
  const { user, loading } = useAuth();
  if (loading) return <FullPageLoader />;
  if (!user) return <Navigate to="/login" replace />;
  return <Outlet />;
}

/** Signed-in users skip the login screen and go straight to their dashboard. */
function PublicOnlyRoute() {
  const { user, loading } = useAuth();
  if (loading) return <FullPageLoader />;
  if (user) return <Navigate to="/dashboard" replace />;
  return <Outlet />;
}

function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <FullPageLoader />;
  return <Navigate to={user ? '/dashboard' : '/login'} replace />;
}

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <ToastProvider>
          <AuthProvider>
            <ActivityTracker />
            <Routes>
              <Route path="/" element={<HomeRedirect />} />

              <Route element={<PublicOnlyRoute />}>
                <Route path="/login" element={<LoginPage />} />
              </Route>

              <Route path="/auth/callback" element={<AuthCallbackPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />

              <Route element={<ProtectedRoute />}>
                <Route path="/dashboard" element={<DashboardPage />} />
              </Route>

              {/* Owner-only. The page locks itself for everyone else, and the
                  Supabase RPC refuses non-owners server-side (app_admins). */}
              <Route path="/admin" element={<AdminPage />} />

              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
}
