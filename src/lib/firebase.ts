// src/lib/firebase.ts
import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { initializeFirestore } from 'firebase/firestore';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { RECAPTCHA_SITE_KEY, loadEnterprise } from './recaptcha';


const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  firestoreDatabaseId: import.meta.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID,
};

// Initialize Firebase App
const app = initializeApp(firebaseConfig);

// App Check: every Firestore/Auth request carries a reCAPTCHA Enterprise-backed
// token, so the database can refuse traffic that doesn't come from this site.
// It does nothing until enforcement is switched on in the Firebase console
// (README → "reCAPTCHA and App Check"). Must run before other services start.
declare global {
  // eslint-disable-next-line no-var
  var FIREBASE_APPCHECK_DEBUG_TOKEN: string | boolean | undefined;
}
if (typeof window !== 'undefined' && import.meta.env.VITE_APPCHECK !== 'off') {
  const debugToken = import.meta.env.VITE_APPCHECK_DEBUG_TOKEN;
  if (debugToken) {
    // Local development: a debug token registered in the console stands in for
    // reCAPTCHA. "true" makes the SDK generate one and print it to the console.
    self.FIREBASE_APPCHECK_DEBUG_TOKEN = debugToken === 'true' ? true : debugToken;
  }
  // The index.html tag has already run by now (it comes before this module).
  // If it was blocked, App Check would wait for reCAPTCHA forever, and every
  // Firestore request would wait with it, so go without App Check instead.
  if (!debugToken && (window.__recaptchaFailed || !window.grecaptcha?.enterprise)) {
    console.warn('reCAPTCHA did not load; App Check is off for this visit.');
  } else {
    try {
      initializeAppCheck(app, {
        provider: guardedProvider(new ReCaptchaEnterpriseProvider(RECAPTCHA_SITE_KEY)),
        isTokenAutoRefreshEnabled: true,
      });
    } catch (error) {
      console.warn('App Check could not start; requests will go without App Check tokens.', error);
    }
  }
}

/**
 * The script can load while the rest of reCAPTCHA never does (gstatic.com
 * blocked, a proxy breaking it). The provider would then wait without a
 * timeout, holding up every Firestore and Auth request. This makes it fail
 * instead once reCAPTCHA gives up (8s), and App Check carries on without a
 * token, which is what it does for any provider error.
 */
function guardedProvider(provider: ReCaptchaEnterpriseProvider): ReCaptchaEnterpriseProvider {
  // getToken isn't in the public typings, but it is what App Check calls.
  const internal = provider as unknown as { getToken?: (...args: unknown[]) => Promise<unknown> };
  const getToken = internal.getToken;
  if (typeof getToken !== 'function') return provider;
  internal.getToken = async (...args: unknown[]) => {
    if (!(await loadEnterprise())) throw new Error('reCAPTCHA is unavailable, so no App Check token.');
    return getToken.apply(provider, args);
  };
  return provider;
}

// Export other Firebase services
export const auth = getAuth(app);
// ignoreUndefinedProperties: optional fields (e.g. a dose that wasn't charted)
// are dropped instead of the whole write being rejected.
export const db = initializeFirestore(app, { ignoreUndefinedProperties: true }, firebaseConfig.firestoreDatabaseId);
export const googleProvider = new GoogleAuthProvider();

// --- Your existing Firestore error handling and types ---
export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  }
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
