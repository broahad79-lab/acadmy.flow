import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useApp } from '../store/AppContext';
import type { StaffMember } from '../types';
import { DEMO_PASSWORD } from './permissions';

export interface LoginResult {
  ok: boolean;
  error?: string;
}

interface AuthState {
  user: StaffMember | null;
  login: (email: string, password: string) => LoginResult;
  logout: () => void;
}

const AuthContext = createContext<AuthState | null>(null);
const SESSION_KEY = 'academyflow.demo.session';

export function AuthProvider({ children }: { children: ReactNode }) {
  const { staff } = useApp();
  const [userId, setUserId] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(SESSION_KEY);
    } catch {
      return null;
    }
  });

  // A session is only valid while the account still exists and is active.
  const user = useMemo(() => {
    const found = staff.find((s) => s.id === userId);
    return found && found.status === 'active' ? found : null;
  }, [staff, userId]);

  useEffect(() => {
    if (userId && !user) {
      setUserId(null);
      try {
        sessionStorage.removeItem(SESSION_KEY);
      } catch {
        // sessionStorage unavailable — session simply won't persist
      }
    }
  }, [userId, user]);

  const value = useMemo<AuthState>(
    () => ({
      user,
      login: (email, password) => {
        const account = staff.find(
          (s) => s.email.toLowerCase() === email.trim().toLowerCase()
        );
        if (!account) return { ok: false, error: 'No demo account found with that email.' };
        if (password !== DEMO_PASSWORD)
          return { ok: false, error: `Incorrect password. This demo uses the shared password "${DEMO_PASSWORD}".` };
        if (account.status !== 'active')
          return { ok: false, error: 'This account is inactive. Ask an administrator to reactivate it.' };
        setUserId(account.id);
        try {
          sessionStorage.setItem(SESSION_KEY, account.id);
        } catch {
          // sessionStorage unavailable — session simply won't persist
        }
        return { ok: true };
      },
      logout: () => {
        setUserId(null);
        try {
          sessionStorage.removeItem(SESSION_KEY);
        } catch {
          // sessionStorage unavailable — session simply won't persist
        }
      },
    }),
    [user, staff]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
