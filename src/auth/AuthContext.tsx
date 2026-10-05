import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { 
  beforeAuthStateChanged,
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
   * click). If it resolves to an error, the Google account is never signed in
   * (in this tab or any other) and whoever was signed in before (e.g. a guest)
   * stays.
   */
  signInWithGoogle: (check?: Promise<Error | null>) => Promise<{ ok: boolean; error?: string }>;
  signInAsGuest: (displayName: string) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const GUEST_KEY = 'monica_guest_user';
// A check that hasn't answered by then lets the sign-in through, like any
// other reCAPTCHA infrastructure problem.
const CHECK_TIMEOUT_MS = 20_000;

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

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
        setUser(toAuthUser(firebaseUser));
        localStorage.removeItem(GUEST_KEY);
      } else if (!localStorage.getItem(GUEST_KEY)) {
        setUser(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const signInWithGoogle = useCallback(async (check?: Promise<Error | null>) => {
    const outcome: { refused: Error | null } = { refused: null };
    // Runs after the popup and before Firebase saves the new user, so a refused
    // sign-in leaves no session behind.
    const unsubscribe = check
      ? beforeAuthStateChanged(auth, async (next) => {
          if (!next) return;
          let timer: ReturnType<typeof setTimeout> | undefined;
          const timeout = new Promise<null>((resolve) => {
            timer = setTimeout(() => resolve(null), CHECK_TIMEOUT_MS);
          });
          outcome.refused = await Promise.race([check, timeout]);
          clearTimeout(timer);
          if (outcome.refused) throw outcome.refused;
        })
      : undefined;
    try {
      const result = await signInWithPopup(auth, googleProvider);
      if (result.user) {
        return { ok: true };
      }
      return { ok: false, error: 'No user returned from Google sign-in' };
    } catch (e) {
      if (outcome.refused) return { ok: false, error: outcome.refused.message };
      console.error('Login error:', e);
      return { ok: false, error: (e as Error).message };
    } finally {
      unsubscribe?.();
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
