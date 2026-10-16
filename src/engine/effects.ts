import { ActiveEffect, PatientState } from '../types';

/**
 * Time-course of a drug effect.
 *
 * Each tracked effect carries a set of numeric `delta`s (change from the patient's
 * state at the time it was given) and a 0..1 *envelope* that says how much of that
 * change is currently in force:
 *
 *   rise   – linear 0 → 1 over `onset` seconds
 *   hold   – 1 until `decayStart` (default 60 % of `duration`)
 *   fall   – linear 1 → 0 at `duration`  (the drug wearing off)
 *
 * The engine applies only the *change* in envelope each tick, so several drugs
 * stack additively and each one cleanly reverses itself as it wears off.
 */

export const DEFAULT_HOLD_FRACTION = 0.6;

export function effectEnvelope(effect: ActiveEffect, now: number): number {
  const e = now - effect.startTime;
  if (e <= 0) return 0;
  if (e >= effect.duration) return 0;
  const rise = Math.min(1, e / Math.max(1, effect.onset));
  const decayStart = Math.max(effect.onset, effect.decayStart ?? effect.duration * DEFAULT_HOLD_FRACTION);
  if (e < decayStart) return rise;
  const fall = 1 - (e - decayStart) / Math.max(1, effect.duration - decayStart);
  return Math.max(0, Math.min(rise, fall));
}

/**
 * Split an effect's target state into numeric deltas (relative to `current`)
 * and everything else (flags, rhythm…), which are applied as-is while active.
 */
export function splitEffect(
  current: PatientState,
  target: Partial<PatientState>,
): { delta: Record<string, number>; flags: Partial<PatientState> } {
  const delta: Record<string, number> = {};
  const flags: Record<string, unknown> = {};
  const cur = current as unknown as Record<string, unknown>;
  for (const [key, value] of Object.entries(target)) {
    const base = cur[key];
    if (typeof value === 'number' && typeof base === 'number') {
      const d = value - base;
      if (d !== 0) delta[key] = d;
    } else {
      flags[key] = value;
    }
  }
  return { delta, flags: flags as Partial<PatientState> };
}

/** Make an active effect start wearing off now, over `span` seconds (e.g. antagonist given). */
export function releaseEffect(effect: ActiveEffect, now: number, span = 45): ActiveEffect {
  const e = Math.max(0, now - effect.startTime);
  return { ...effect, decayStart: e, duration: e + span };
}

// Vitals the engine keeps rounded to whole numbers every tick. Their share of a
// drug effect is tracked as a running whole-number total; rounding each tick's
// small increment separately would bias the result (e.g. -1.57/tick → -2/tick).
const INTEGER_KEYS = new Set([
  'bis', 'hr', 'bpSys', 'bpDia', 'rr', 'tof', 'spo2', 'glucose',
  'sv', 'svr', 'etco2', 'peakPressure',
]);

/** Amount of `key`'s delta that should be in force at envelope level `env`. */
export function wantedAmount(key: string, delta: number, env: number): number {
  const v = delta * env;
  return INTEGER_KEYS.has(key) ? Math.round(v) : v;
}
