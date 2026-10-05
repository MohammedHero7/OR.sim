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
//   RECAPTCHA_FAIL_CLOSED optional, "true" to reject when Google can't be asked
// Without PROJECT_ID + API_KEY every request is allowed (and logged once), so
// the app keeps working until it's configured.

import type { Express, Request, Response } from "express";

const DEFAULT_SITE_KEY = "6Lc7Y98tAAAAAFNEj1NizuEczVh2K4197Lt0awcm";
const ACTIONS = new Set(["LOGIN", "CREATE_GROUP", "JOIN_GROUP", "INVITE_LOOKUP"]);
const API_BASE = process.env.RECAPTCHA_API_BASE || "https://recaptchaenterprise.googleapis.com";

// Each call creates a (billable after 10k/month) assessment, so cap how often
// one client can ask.
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 20;
const hits = new Map<string, number[]>();

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 10_000) {
    for (const [key, times] of hits) if (!times.some((t) => now - t < WINDOW_MS)) hits.delete(key);
  }
  return recent.length > MAX_PER_WINDOW;
}

export interface Verdict {
  ok: boolean;
  reason?: "not-configured" | "unavailable" | "invalid-token" | "action-mismatch" | "low-score";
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
    return failClosed ? { ok: false, reason: "not-configured" } : { ok: true, reason: "not-configured" };
  }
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
      return failClosed ? { ok: false, reason: "unavailable" } : { ok: true, reason: "unavailable" };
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
    return failClosed ? { ok: false, reason: "unavailable" } : { ok: true, reason: "unavailable" };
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
    if (rateLimited(ip)) return res.status(429).json({ ok: false, reason: "rate-limited" });
    const verdict = await assess(token, action, { ip, userAgent: req.get("user-agent") });
    // Only ok/reason go back — never the score, which would help tune a bot.
    res.json({ ok: verdict.ok, reason: verdict.reason });
  });
}
