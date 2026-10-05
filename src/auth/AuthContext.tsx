import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { 
  onAuthStateChanged, 
  signInWithPopup, 
  signOut as firebaseSignOut, 
  User as FirebaseUser 
} from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';

export interface AuthUser {
  id: string;
  email: string | null;
  displayName: string;
  avatarUrl: string | null;
  // Guest accounts are session-scoped and don't exist in Firebase Auth
  guest: boolean;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  /**
   * `check` runs alongside the popup (which has to open straight from the
   * click). If it resolves to an error, the Google session is dropped before
   * anyone sees it and whoever was signed in before (e.g. a guest) stays.
   */
  signInWithGoogle: (check?: Promise<Error | null>) => Promise<{ ok: boolean; error?: string }>;
  signInAsGuest: (displayName: string) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const GUEST_KEY = 'monica_guest_user';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  // Set while a sign-in waits on its check; the auth listener leaves `user` alone meanwhile.
  const pendingCheck = useRef(false);

  useEffect(() => {
    // Try to restore a guest session immediately
    const guestRaw = localStorage.getItem(GUEST_KEY);
    if (guestRaw) {
      try {
        const g = JSON.parse(guestRaw);
        if (g?.displayName) {
          setUser({
            id: g.id,
            email: null,
            displayName: g.displayName,
            avatarUrl: null,
            guest: true,
          });
        }
      } catch { /* ignore cursor */ }
    }

    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      if (firebaseUser) {
        if (!pendingCheck.current) {
          setUser(toAuthUser(firebaseUser));
          localStorage.removeItem(GUEST_KEY);
        }
      } else if (!localStorage.getItem(GUEST_KEY)) {
        setUser(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const signInWithGoogle = useCallback(async (check?: Promise<Error | null>) => {
    pendingCheck.current = !!check;
    try {
      const result = await signInWithPopup(auth, googleProvider);
      if (!result.user) {
        return { ok: false, error: 'No user returned from Google sign-in' };
      }
      if (check) {
        const failure = await check;
        if (failure) {
          // Not the context's signOut: that would also end a guest session.
          await firebaseSignOut(auth).catch((e) => console.error('Sign out error:', e));
          return { ok: false, error: failure.message };
        }
        setUser(toAuthUser(result.user));
        localStorage.removeItem(GUEST_KEY);
      }
      return { ok: true };
    } catch (e) {
      console.error('Login error:', e);
      return { ok: false, error: (e as Error).message };
    } finally {
      pendingCheck.current = false;
    }
  }, []);

  const signInAsGuest = useCallback((displayName: string) => {
    const trimmed = displayName.trim();
    if (!trimmed) return;
    const guest: AuthUser = {
      id: `guest_${crypto.randomUUID()}`,
      email: null,
      displayName: trimmed,
      avatarUrl: null,
      guest: true,
    };
    localStorage.setItem(GUEST_KEY, JSON.stringify(guest));
    setUser(guest);
  }, []);

  const signOut = useCallback(async () => {
    localStorage.removeItem(GUEST_KEY);
    try {
      await firebaseSignOut(auth);
    } catch (e) {
      console.error('Sign out error:', e);
    }
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, signInWithGoogle, signInAsGuest, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

function toAuthUser(u: FirebaseUser): AuthUser {
  return {
    id: u.uid,
    email: u.email,
    displayName: u.displayName || u.email?.split('@')[0] || 'User',
    avatarUrl: u.photoURL,
    guest: false,
  };
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
