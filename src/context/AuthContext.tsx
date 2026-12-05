'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { ApiError, apiFetch } from '../lib/api.ts';
import type { UserProfileDto } from '../types/domain.ts';

interface AuthContextValue {
  profile: UserProfileDto | null;
  loading: boolean;
  error: string | null;
  signInWithGoogle: (nextPath?: string | null) => void;
  signInWithEmail: (email: string, password: string) => Promise<UserProfileDto | null>;
  signUpWithEmail: (
    name: string,
    email: string,
    password: string
  ) => Promise<UserProfileDto | null>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const PROFILE_CACHE_KEY = 'folioqr:session_profile';

function readCachedProfile(): UserProfileDto | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(PROFILE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UserProfileDto>;
    if (
      typeof parsed.uid === 'string' &&
      typeof parsed.email === 'string' &&
      (parsed.role === 'admin' || parsed.role === 'customer')
    ) {
      return parsed as UserProfileDto;
    }
    return null;
  } catch {
    return null;
  }
}

function writeCachedProfile(profile: UserProfileDto | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!profile) {
      window.sessionStorage.removeItem(PROFILE_CACHE_KEY);
    } else {
      window.sessionStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify(profile));
    }
  } catch {
    // ignore storage quota errors
  }
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<UserProfileDto | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const applyProfile = useCallback((next: UserProfileDto | null) => {
    writeCachedProfile(next);
    setProfile(next);
  }, []);

  const refreshProfile = useCallback(async () => {
    try {
      const data = await apiFetch<{ profile: UserProfileDto }>('/api/me');
      applyProfile(data.profile);
      setError(null);
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 401)) {
        setError(err instanceof Error ? err.message : 'Unable to load account profile.');
      }
      applyProfile(null);
    }
  }, [applyProfile]);

  useEffect(() => {
    const cached = readCachedProfile();
    if (cached) {
      setProfile(cached);
      setLoading(false);
    }
    refreshProfile().finally(() => setLoading(false));
  }, [refreshProfile]);

  const authenticate = useCallback(
    async (path: string, payload: unknown): Promise<UserProfileDto | null> => {
      setError(null);
      try {
        const data = await apiFetch<{ profile: UserProfileDto }>(path, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        applyProfile(data.profile);
        return data.profile;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Authentication failed. Please try again.';
        setError(message);
        throw new Error(message);
      }
    },
    [applyProfile]
  );

  const signInWithGoogle = useCallback((nextPath?: string | null) => {
    const query = nextPath ? `?next=${encodeURIComponent(nextPath)}` : '';
    window.location.assign(`/api/auth/google${query}`);
  }, []);

  const signInWithEmail = useCallback(
    (email: string, password: string) => authenticate('/api/auth/login', { email, password }),
    [authenticate]
  );

  const signUpWithEmail = useCallback(
    (name: string, email: string, password: string) =>
      authenticate('/api/auth/signup', { name, email, password }),
    [authenticate]
  );

  const logout = useCallback(async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' });
    writeCachedProfile(null);
    // Full reload so nothing from the signed-out account stays in memory.
    window.location.assign('/');
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      profile,
      loading,
      error,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      logout,
      refreshProfile,
    }),
    [profile, loading, error, signInWithGoogle, signInWithEmail, signUpWithEmail, logout, refreshProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider.');
  }
  return ctx;
}
