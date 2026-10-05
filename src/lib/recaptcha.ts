// reCAPTCHA Enterprise (score-based, invisible). The script is loaded in
// index.html with ?render=<site key> so it is ready before the app — and before
// Firebase App Check, which reuses it. Each protected action gets a fresh
// token (they expire after two minutes) that the backend assesses.

/** Public site key — safe to ship in client code. Keep in sync with index.html. */
export const RECAPTCHA_SITE_KEY = '6Lc7Y98tAAAAAFNEj1NizuEczVh2K4197Lt0awcm';

export type RecaptchaAction = 'LOGIN' | 'CREATE_GROUP' | 'JOIN_GROUP' | 'INVITE_LOOKUP';

interface Enterprise {
  ready(cb: () => void): void;
  execute(siteKey: string, options: { action: string }): Promise<string>;
}

declare global {
  interface Window {
    grecaptcha?: { enterprise?: Enterprise };
    /** Set by the index.html tag's onerror when the script can't load. */
    __recaptchaFailed?: boolean;
  }
}

/** Shown when the backend refuses a protected action. */
export class HumanCheckFailedError extends Error {
  constructor(
    message = "We couldn't confirm this came from a person (reCAPTCHA). Please try again — if it keeps happening, " +
      'try another browser or network, or turn off extensions that block Google scripts.'
  ) {
    super(message);
  }
}

const SCRIPT_SRC = `https://www.google.com/recaptcha/enterprise.js?render=${RECAPTCHA_SITE_KEY}`;

let ready: Promise<Enterprise | null> | null = null;
let failedBefore = false;

/**
 * The loaded API, or null if it can't be loaded (blocked, offline). Waits up
 * to 8s the first time; once that has failed, later calls only give a late
 * load a moment, so a blocked script doesn't stall every action.
 */
export function loadEnterprise(): Promise<Enterprise | null> {
  if (ready) return ready;
  if (window.__recaptchaFailed && !window.grecaptcha?.enterprise) return Promise.resolve(null);
  const timeoutMs = failedBefore ? 300 : 8000;
  ready = new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), timeoutMs);
    const whenReady = () => {
      const api = window.grecaptcha?.enterprise;
      if (!api) return false;
      api.ready(() => {
        clearTimeout(timer);
        resolve(api);
      });
      return true;
    };
    if (whenReady()) return;
    // Pages without the index.html tag (tests, embeds): load it here.
    if (!document.querySelector('script[src*="recaptcha/enterprise.js"]')) {
      const s = document.createElement('script');
      s.src = SCRIPT_SRC;
      s.async = true;
      s.onerror = () => {
        window.__recaptchaFailed = true;
        resolve(null);
      };
      document.head.appendChild(s);
    }
    const poll = setInterval(() => {
      if (whenReady()) clearInterval(poll);
    }, 100);
    setTimeout(() => clearInterval(poll), timeoutMs);
  });
  // A failed load shouldn't stick for the whole session.
  ready.then((api) => {
    if (!api) {
      failedBefore = true;
      ready = null;
    }
  });
  return ready;
}

/** A fresh token for `action`, or null when reCAPTCHA is unavailable. */
export async function getRecaptchaToken(action: RecaptchaAction): Promise<string | null> {
  const api = await loadEnterprise();
  if (!api) return null;
  try {
    return await api.execute(RECAPTCHA_SITE_KEY, { action });
  } catch (error) {
    console.warn('reCAPTCHA execute failed', error);
    return null;
  }
}

/**
 * Ask the backend to assess `action`. Resolves when the request may proceed;
 * throws HumanCheckFailedError when the backend judges it automated.
 *
 * Infrastructure problems (script blocked, backend unreachable or not set up)
 * let the action through: this check is a speed bump in the UI, while the
 * real gate for the database is Firebase App Check (see README).
 */
export async function verifyHuman(action: RecaptchaAction): Promise<void> {
  const token = await getRecaptchaToken(action);
  if (!token) return;
  let verdict: { ok?: boolean; reason?: string } | null = null;
  try {
    const res = await fetch('/api/recaptcha/assess', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, action }),
    });
    if (!res.ok) return;
    verdict = await res.json();
  } catch {
    return; // backend unreachable (e.g. `npm run dev` without server.ts)
  }
  if (verdict?.ok !== false) return;
  // Only a server set to fail closed refuses for these; they aren't a verdict on the person.
  if (verdict.reason === 'rate-limited') {
    throw new HumanCheckFailedError('Too many attempts from your network just now. Wait a minute and try again.');
  }
  if (verdict.reason === 'not-configured' || verdict.reason === 'unavailable' || verdict.reason === 'over-budget') {
    throw new HumanCheckFailedError("The security check isn't available right now. Please try again in a few minutes.");
  }
  throw new HumanCheckFailedError();
}
