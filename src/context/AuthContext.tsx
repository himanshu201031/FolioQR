import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { apiFetch } from '../lib/api.ts';
import { auth, googleAuthProvider } from '../lib/firebase.ts';
import type { UserProfileDto } from '../types/domain.ts';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfileDto | null;
  loading: boolean;
  error: string | null;
  signInWithGoogle: () => Promise<UserProfileDto | null>;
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

function formatFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Please check your credentials and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/operation-not-allowed':
      return 'Email/password sign-in is disabled for this project. Use Continue with Google.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before finishing.';
    default:
      return err instanceof Error ? err.message : 'Authentication failed. Please try again.';
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const initialCached = useMemo(() => readCachedProfile(), []);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfileDto | null>(initialCached);
  const [loading, setLoading] = useState<boolean>(initialCached === null);
  const [error, setError] = useState<string | null>(null);
  const inFlightSyncRef = useRef<{ uid: string; promise: Promise<UserProfileDto | null> } | null>(
    null
  );

  const syncProfile = useCallback(async (user: User | null): Promise<UserProfileDto | null> => {
    if (!user) {
      inFlightSyncRef.current = null;
      writeCachedProfile(null);
      setProfile(null);
      return null;
    }

    if (inFlightSyncRef.current && inFlightSyncRef.current.uid === user.uid) {
      return inFlightSyncRef.current.promise;
    }

    const promise = (async () => {
      try {
        const data = await apiFetch<{ profile: UserProfileDto }>('/api/me', { requireAuth: true });
        writeCachedProfile(data.profile);
        setProfile(data.profile);
        setError(null);
        return data.profile;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to load account profile.';
        setError(message);
        writeCachedProfile(null);
        setProfile(null);
        return null;
      } finally {
        if (inFlightSyncRef.current?.uid === user.uid) {
          inFlightSyncRef.current = null;
        }
      }
    })();

    inFlightSyncRef.current = { uid: user.uid, promise };
    return promise;
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        writeCachedProfile(null);
        setProfile(null);
        setLoading(false);
        return;
      }
      await syncProfile(user);
      setLoading(false);
    });
    return () => unsubscribe();
  }, [syncProfile]);

  const signInWithGoogle = useCallback(async (): Promise<UserProfileDto | null> => {
    setError(null);
    try {
      const result = await signInWithPopup(auth, googleAuthProvider);
      setFirebaseUser(result.user);
      return syncProfile(result.user);
    } catch (err) {
      const message = formatFirebaseAuthError(err);
      setError(message);
      throw new Error(message);
    }
  }, [syncProfile]);

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<UserProfileDto | null> => {
      setError(null);
      try {
        const result = await signInWithEmailAndPassword(auth, email.trim(), password);
        setFirebaseUser(result.user);
        return syncProfile(result.user);
      } catch (err) {
        const message = formatFirebaseAuthError(err);
        setError(message);
        throw new Error(message);
      }
    },
    [syncProfile]
  );

  const signUpWithEmail = useCallback(
    async (name: string, email: string, password: string): Promise<UserProfileDto | null> => {
      setError(null);
      try {
        const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
        const trimmedName = name.trim();
        if (trimmedName) {
          await updateProfile(result.user, { displayName: trimmedName });
          await result.user.getIdToken(true);
        }
        setFirebaseUser(result.user);
        return syncProfile(result.user);
      } catch (err) {
        const message = formatFirebaseAuthError(err);
        setError(message);
        throw new Error(message);
      }
    },
    [syncProfile]
  );

  const logout = useCallback(async () => {
    await signOut(auth);
    inFlightSyncRef.current = null;
    writeCachedProfile(null);
    setFirebaseUser(null);
    setProfile(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    await syncProfile(auth.currentUser);
  }, [syncProfile]);

  const value = useMemo<AuthContextValue>(
    () => ({
      firebaseUser,
      profile,
      loading,
      error,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      logout,
      refreshProfile,
    }),
    [
      firebaseUser,
      profile,
      loading,
      error,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      logout,
      refreshProfile,
    ]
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
