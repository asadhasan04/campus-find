'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { AuthUserDTO } from '@campus-find/types';
import { apiRequest, setAccessToken } from '@/lib/api';

interface AuthContextValue {
  user: AuthUserDTO | null;
  loading: boolean;
  setSessionUser: (user: AuthUserDTO | null, accessToken?: string | null) => void;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUserDTO | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const me = await apiRequest<AuthUserDTO>('/users/me');
      setUser(me);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const setSessionUser = useCallback(
    (nextUser: AuthUserDTO | null, accessToken?: string | null) => {
      if (accessToken !== undefined) {
        setAccessToken(accessToken);
      }
      setUser(nextUser);
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session state even if server session already expired
    } finally {
      setAccessToken(null);
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, setSessionUser, refreshUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
