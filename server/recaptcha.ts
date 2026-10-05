// reCAPTCHA Enterprise assessment endpoint: POST /api/recaptcha/assess
// { token, action } -> { ok }. The browser gets a token per protected action
// (src/lib/recaptcha.ts); this asks Google whether it's valid, was issued for
// that action, and scores as human.
//
// Configuration (environment):
//   RECAPTCHA_PROJECT_ID  Google Cloud project that owns the reCAPTCHA key
//   RECAPTCHA_API_KEY     API key restricted to the reCAPTCHA Enterprise API
//   RECAPTCHA_SITE_KEY    optional, defaults to the site key the app ships
//   RECAPTCHA_MIN_SCORE   optional, 0–1, default 0.5
//   RECAPTCHA_DAILY_BUDGET optional, most assessments to create per UTC day,
//                         default 250 (keeps a month under the free 10,000,
//                         which App Check's own assessments also draw on)
//   RECAPTCHA_FAIL_CLOSED optional, "true" to reject when Google can't be asked
//                         (not configured, unreachable, over budget, rate limited)
// Without PROJECT_ID + API_KEY every request is allowed (and logged once), so
// the app keeps working until it's configured.

import type { Express, Request, Response } from "express";

const DEFAULT_SITE_KEY = "6Lc7Y98tAAAAAFNEj1NizuEczVh2K4197Lt0awcm";
const ACTIONS = new Set(["LOGIN", "CREATE_GROUP", "JOIN_GROUP", "INVITE_LOOKUP"]);
const API_BASE = process.env.RECAPTCHA_API_BASE || "https://recaptchaenterprise.googleapis.com";

// Each call creates a (billable after 10k/month) assessment, and anyone can
// post junk tokens here, so cap what one client and everyone together can spend.
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 10;
const hits = new Map<string, number[]>();

/** IPv6 clients usually get a whole /64, so count them per prefix. */
export function clientKey(ip: string): string {
  const addr = ip.replace(/^::ffff:/i, "").replace(/%.*$/, "");
  if (!addr.includes(":")) return addr;
  const [head, tail] = addr.split("::");
  const h = head ? head.split(":") : [];
  const t = tail ? tail.split(":") : [];
  const groups = tail === undefined ? h : [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill("0"), ...t];
  return groups
    .slice(0, 4)
    .map((g) => g.toLowerCase().replace(/^0+(?=.)/, ""))
    .join(":") + "::/64";
}

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const key = clientKey(ip);
  const recent = (hits.get(key) || []).filter((t) => now - t < WINDOW_MS);
  // Refused requests don't count, so retries can't keep a client locked out.
  const limited = recent.length >= MAX_PER_WINDOW;
  if (!limited) recent.push(now);
  hits.set(key, recent);
  if (hits.size > 10_000) {
    for (const [k, times] of hits) if (!times.some((t) => now - t < WINDOW_MS)) hits.delete(k);
  }
  return limited;
}

let budgetDay = "";
let spentToday = 0;
let warnedBudgetDay = "";

/** Counts one assessment against today's budget; false once it's used up. */
function takeFromBudget(): boolean {
  const parsed = Number(process.env.RECAPTCHA_DAILY_BUDGET);
  const budget = process.env.RECAPTCHA_DAILY_BUDGET && Number.isFinite(parsed) ? parsed : 250;
  const today = new Date().toISOString().slice(0, 10);
  if (today !== budgetDay) {
    budgetDay = today;
    spentToday = 0;
  }
  if (spentToday >= budget) {
    if (warnedBudgetDay !== today) {
      console.warn(`reCAPTCHA: daily budget of ${budget} assessments used up — skipping assessments until tomorrow (UTC).`);
      warnedBudgetDay = today;
    }
    return false;
  }
  spentToday++;
  return true;
}

export interface Verdict {
  ok: boolean;
  reason?:
    | "not-configured"
    | "unavailable"
    | "rate-limited"
    | "over-budget"
    | "invalid-token"
    | "action-mismatch"
    | "low-score";
}

interface Assessment {
  tokenProperties?: { valid?: boolean; invalidReason?: string; action?: string; hostname?: string };
  riskAnalysis?: { score?: number; reasons?: string[] };
}

/** Pure decision from Google's assessment — exported for tests. */
export function judge(assessment: Assessment, expectedAction: string, minScore: number): Verdict {
  const tp = assessment.tokenProperties || {};
  if (!tp.valid) return { ok: false, reason: "invalid-token" };
  if (tp.action !== expectedAction) return { ok: false, reason: "action-mismatch" };
  const score = assessment.riskAnalysis?.score;
  if (typeof score !== "number" || score < minScore) return { ok: false, reason: "low-score" };
  return { ok: true };
}

let warnedUnconfigured = false;

export async function assess(token: string, action: string, meta: { ip?: string; userAgent?: string }): Promise<Verdict> {
  const projectId = process.env.RECAPTCHA_PROJECT_ID;
  const apiKey = process.env.RECAPTCHA_API_KEY;
  const failClosed = process.env.RECAPTCHA_FAIL_CLOSED === "true";
  if (!projectId || !apiKey) {
    if (!warnedUnconfigured) {
      console.warn("reCAPTCHA: RECAPTCHA_PROJECT_ID / RECAPTCHA_API_KEY not set — assessments are skipped.");
      warnedUnconfigured = true;
    }
    return { ok: !failClosed, reason: "not-configured" };
  }
  // Limits only matter once assessments cost something.
  if (rateLimited(meta.ip || "unknown")) return { ok: !failClosed, reason: "rate-limited" };
  if (!takeFromBudget()) return { ok: !failClosed, reason: "over-budget" };
  const parsed = Number(process.env.RECAPTCHA_MIN_SCORE);
  const minScore = process.env.RECAPTCHA_MIN_SCORE && Number.isFinite(parsed) ? parsed : 0.5;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(
      `${API_BASE}/v1/projects/${encodeURIComponent(projectId)}/assessments?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          event: {
            token,
            siteKey: process.env.RECAPTCHA_SITE_KEY || DEFAULT_SITE_KEY,
            expectedAction: action,
            userIpAddress: meta.ip,
            userAgent: meta.userAgent,
          },
        }),
      }
    );
    if (!res.ok) {
      console.error(`reCAPTCHA: assessment failed with HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
      return { ok: !failClosed, reason: "unavailable" };
    }
    const assessment = (await res.json()) as Assessment;
    const verdict = judge(assessment, action, minScore);
    if (!verdict.ok) {
      console.info(
        `reCAPTCHA: rejected ${action} (${verdict.reason}; score=${assessment.riskAnalysis?.score}, ` +
          `invalidReason=${assessment.tokenProperties?.invalidReason}, hostname=${assessment.tokenProperties?.hostname})`
      );
    }
    return verdict;
  } catch (error) {
    console.error("reCAPTCHA: assessment request error", error);
    return { ok: !failClosed, reason: "unavailable" };
  } finally {
    clearTimeout(timeout);
  }
}

export function registerRecaptchaRoutes(app: Express): void {
  app.post("/api/recaptcha/assess", async (req: Request, res: Response) => {
    const { token, action } = (req.body || {}) as { token?: unknown; action?: unknown };
    if (typeof token !== "string" || token.length < 20 || token.length > 4096 || typeof action !== "string" || !ACTIONS.has(action)) {
      return res.status(400).json({ ok: false, reason: "bad-request" });
    }
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    const verdict = await assess(token, action, { ip, userAgent: req.get("user-agent") });
    // Only ok/reason go back — never the score, which would help tune a bot.
    res.json({ ok: verdict.ok, reason: verdict.reason });
  });
}
