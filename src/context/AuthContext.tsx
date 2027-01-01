import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { backend, backendMode } from '../lib/data';
import type { AuthUser, BackendMode, SignUpResult } from '../types';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  mode: BackendMode;
  signIn(email: string, password: string): Promise<AuthUser>;
  signUp(fullName: string, email: string, password: string): Promise<SignUpResult>;
  signOut(): Promise<void>;
  resendVerification(email: string): Promise<void>;
  requestPasswordReset(email: string): Promise<void>;
  completeAuthRedirect(search: string, hash: string): Promise<AuthUser | null>;
  updatePassword(password: string): Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    backend.auth
      .getSession()
      .then((sessionUser) => {
        if (active) setUser(sessionUser);
      })
      .catch((error) => {
        console.error('[paisa] Could not restore session:', error);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const unsubscribe = backend.auth.onAuthStateChange((nextUser) => {
      if (!active) return;
      setUser(nextUser);
      setLoading(false);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const nextUser = await backend.auth.signIn(email, password);
    setUser(nextUser);
    return nextUser;
  }, []);

  const signUp = useCallback(async (fullName: string, email: string, password: string) => {
    const result = await backend.auth.signUp(fullName, email, password);
    if (result.user && !result.needsVerification) {
      setUser(result.user);
    }
    return result;
  }, []);

  const signOut = useCallback(async () => {
    await backend.auth.signOut();
    setUser(null);
  }, []);

  const resendVerification = useCallback(async (email: string) => {
    await backend.auth.resendVerification(email);
  }, []);

  const requestPasswordReset = useCallback(async (email: string) => {
    await backend.auth.requestPasswordReset(email);
  }, []);

  const completeAuthRedirect = useCallback(async (search: string, hash: string) => {
    const nextUser = await backend.auth.completeAuthRedirect(search, hash);
    setUser(nextUser);
    setLoading(false);
    return nextUser;
  }, []);

  const updatePassword = useCallback(async (password: string) => {
    await backend.auth.updatePassword(password);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      mode: backendMode,
      signIn,
      signUp,
      signOut,
      resendVerification,
      requestPasswordReset,
      completeAuthRedirect,
      updatePassword,
    }),
    [
      user,
      loading,
      signIn,
      signUp,
      signOut,
      resendVerification,
      requestPasswordReset,
      completeAuthRedirect,
      updatePassword,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>.');
  return context;
}
