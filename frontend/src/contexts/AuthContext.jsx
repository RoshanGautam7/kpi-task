import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import * as api from '@/api/auth';

const AuthContext = createContext(null);

// status: 'loading' until the first resume attempt settles, then 'authenticated'
// or 'anonymous'. The signed-in user and the first-run flag live here too.
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState('loading');
  const [setupRequired, setSetupRequired] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      // Whether the team has its first account yet (best-effort; ignore if the
      // API is unreachable — the sign-in screen is a safe default).
      try {
        const state = await api.getSetupState();
        if (active) setSetupRequired(state.setupRequired);
      } catch {
        /* leave setupRequired false */
      }
      // Resume an existing session from the refresh cookie.
      try {
        const grant = await api.resumeSession();
        if (active) {
          setUser(grant.user);
          setStatus('authenticated');
        }
      } catch {
        if (active) setStatus('anonymous');
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const value = useMemo(
    () => ({
      user,
      status,
      setupRequired,
      isAuthenticated: status === 'authenticated',
      async login(email, password) {
        const grant = await api.login({ email, password });
        setUser(grant.user);
        setSetupRequired(false);
        setStatus('authenticated');
        return grant;
      },
      async acceptInvitation(body) {
        const grant = await api.acceptInvitation(body);
        setUser(grant.user);
        setSetupRequired(false);
        setStatus('authenticated');
        return grant;
      },
      async logout() {
        try {
          await api.logout();
        } finally {
          setUser(null);
          setStatus('anonymous');
        }
      },
      async logoutEverywhere() {
        try {
          await api.logoutAll();
        } finally {
          setUser(null);
          setStatus('anonymous');
        }
      },
      async refreshUser() {
        const { user: fresh } = await api.getMe();
        setUser(fresh);
        return fresh;
      },
    }),
    [user, status, setupRequired],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}
