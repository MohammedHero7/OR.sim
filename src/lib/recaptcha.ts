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
  }
}

/** Shown when the backend judges a request to be automated. */
export class HumanCheckFailedError extends Error {
  constructor() {
    super(
      "We couldn't confirm this came from a person (reCAPTCHA). Please try again — if it keeps happening, " +
        'try another browser or network, or turn off extensions that block Google scripts.'
    );
  }
}

const SCRIPT_SRC = `https://www.google.com/recaptcha/enterprise.js?render=${RECAPTCHA_SITE_KEY}`;

let ready: Promise<Enterprise | null> | null = null;

/** The loaded API, or null if it can't be loaded (blocked, offline). */
function loadEnterprise(timeoutMs = 8000): Promise<Enterprise | null> {
  if (ready) return ready;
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
      document.head.appendChild(s);
    }
    const poll = setInterval(() => {
      if (whenReady()) clearInterval(poll);
    }, 100);
    setTimeout(() => clearInterval(poll), timeoutMs);
  });
  // A failed load shouldn't stick for the whole session.
  ready.then((api) => {
    if (!api) ready = null;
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
  let verdict: { ok?: boolean } | null = null;
  try {
    const res = await fetch('/api/recaptcha/assess', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, action }),
    });
    if (res.status === 429) throw new HumanCheckFailedError();
    if (!res.ok) return;
    verdict = await res.json();
  } catch (error) {
    if (error instanceof HumanCheckFailedError) throw error;
    return; // backend unreachable (e.g. `npm run dev` without server.ts)
  }
  if (verdict && verdict.ok === false) throw new HumanCheckFailedError();
}
