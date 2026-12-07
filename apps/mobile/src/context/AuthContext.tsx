import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import type { AuthUserDTO } from '@campus-find/types';
import { clearTokens, mobileApiRequest, saveTokens } from '@/lib/api';

interface AuthContextValue {
  user: AuthUserDTO | null;
  loading: boolean;
  setSignedInUser: (
    user: AuthUserDTO,
    accessToken: string,
    refreshToken: string
  ) => Promise<void>;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
  registerPushNotifications: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUserDTO | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const me = await mobileApiRequest<AuthUserDTO>('/users/me');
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

  const setSignedInUser = useCallback(
    async (nextUser: AuthUserDTO, accessToken: string, refreshToken: string) => {
      await saveTokens(accessToken, refreshToken);
      setUser(nextUser);
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await mobileApiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // Ignore if session already expired
    } finally {
      await clearTokens();
      setUser(null);
    }
  }, []);

  const registerPushNotifications = useCallback(async (): Promise<string | null> => {
    if (Platform.OS === 'web') return null;

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') return null;

    const tokenData = await Notifications.getDevicePushTokenAsync();
    const token = String(tokenData.data);
    const platform = Platform.OS === 'ios' ? 'ios' : 'android';

    await mobileApiRequest('/notifications/device-tokens', {
      method: 'POST',
      body: JSON.stringify({ platform, token }),
    });

    return token;
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        setSignedInUser,
        refreshUser,
        logout,
        registerPushNotifications,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useMobileAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useMobileAuth must be used inside AuthProvider');
  return ctx;
}
