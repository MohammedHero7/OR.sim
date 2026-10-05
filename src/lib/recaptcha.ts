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
    /** Set (index.html) when a reCAPTCHA script, either stage, fails to load. */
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

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallback), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/**
 * The loaded API, or null if it can't be loaded. Resolves null at once when a
 * reCAPTCHA script has failed to load, else after 8s without ready() the
 * first time and 300ms after that, so a broken load doesn't stall every action.
 */
export function loadEnterprise(): Promise<Enterprise | null> {
  if (ready) return ready;
  if (window.__recaptchaFailed) return Promise.resolve(null);
  const timeoutMs = failedBefore ? 300 : 8000;
  ready = new Promise((resolve) => {
    let queued = false;
    const finish = (api: Enterprise | null) => {
      clearTimeout(timer);
      clearInterval(watch);
      resolve(api);
    };
    const check = () => {
      // ready() only queues until the second-stage script runs, so keep
      // watching for a load failure after queuing.
      if (window.__recaptchaFailed) return finish(null);
      const api = window.grecaptcha?.enterprise;
      if (api && !queued) {
        queued = true;
        api.ready(() => finish(api));
      }
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    const watch = setInterval(check, 100);
    // Pages without the index.html tag (tests, embeds): load it here.
    if (!window.grecaptcha?.enterprise && !document.querySelector('script[src*="recaptcha/enterprise.js"]')) {
      const s = document.createElement('script');
      s.src = SCRIPT_SRC;
      s.async = true;
      s.onerror = () => {
        window.__recaptchaFailed = true;
      };
      document.head.appendChild(s);
    }
    check();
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
    return await withTimeout(api.execute(RECAPTCHA_SITE_KEY, { action }), 8000, null);
  } catch (error) {
    console.warn('reCAPTCHA execute failed', error);
    return null;
  }
}

/**
 * Ask the backend to assess `action`. Resolves when the request may proceed;
 * throws HumanCheckFailedError when the backend refuses it.
 *
 * Infrastructure problems (script blocked, backend unreachable, slow or not
 * set up) let the action through: this check is a speed bump in the UI, while
 * the real gate for the database is Firebase App Check (see README).
 */
export async function verifyHuman(action: RecaptchaAction): Promise<void> {
  const token = await getRecaptchaToken(action);
  if (!token) return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  let verdict: { ok?: boolean; reason?: string } | null = null;
  try {
    const res = await fetch('/api/recaptcha/assess', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, action }),
      signal: controller.signal,
    });
    if (!res.ok) return;
    verdict = await res.json();
  } catch {
    return; // backend unreachable or too slow (e.g. `npm run dev` without server.ts)
  } finally {
    clearTimeout(timer);
  }
  if (verdict?.ok !== false) return;
  if (verdict.reason === 'rate-limited') {
    throw new HumanCheckFailedError('Too many attempts from your network just now. Wait a minute and try again.');
  }
  // Only a server set to fail closed refuses for these; they aren't a verdict on the person.
  if (verdict.reason === 'not-configured') {
    throw new HumanCheckFailedError("This site's security check isn't set up yet, so this is blocked. Please tell the site owner.");
  }
  if (verdict.reason === 'unavailable') {
    throw new HumanCheckFailedError("The security check isn't available right now. Please try again in a few minutes.");
  }
  throw new HumanCheckFailedError();
}
