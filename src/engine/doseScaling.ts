import { MedCategory, PatientState } from '../types';

/**
 * Dose scaling for drug effects.
 *
 * `dose` is a multiplier of the standard dose shown on the syringe (1 = the
 * labelled dose, 0.5 = half, 2 = double).  Medication effect functions describe
 * the full-dose effect as a target state; this scales the *change* from the
 * current state, so a half dose gives roughly half the response.
 */

export const MIN_DOSE = 0;
export const MAX_DOSE = 3;

// Below this fraction of the standard dose, all-or-nothing flags (apnea,
// paralysis…) are not triggered — the dose is sub-clinical for that effect.
const FLAG_DOSE_THRESHOLD = 0.5;

// Physiological bounds so an over-dose can't push a vital into nonsense values.
export const BOUNDS: Partial<Record<keyof PatientState, [number, number]>> = {
  bis: [10, 100],
  hr: [20, 220],
  bpSys: [30, 260],
  bpDia: [15, 160],
  rr: [0, 40],
  tof: [0, 4],
  spo2: [0, 100],
  svr: [300, 3500],
  sv: [15, 150],
};

/** Older patients need less sedative / opioid for the same effect. */
export function ageSensitivity(age: number | undefined, category: MedCategory): number {
  if (!age || (category !== 'induction' && category !== 'opioid')) return 1;
  if (age >= 80) return 1.5;
  if (age >= 65) return 1.25;
  return 1;
}

export function scaleDrugEffect(
  base: PatientState,
  target: Partial<PatientState>,
  dose: number,
  sensitivity = 1,
): Partial<PatientState> {
  const d = Math.min(MAX_DOSE, Math.max(MIN_DOSE, Number.isFinite(dose) ? dose : 1));
  const factor = d * sensitivity;
  const out: Record<string, unknown> = {};
  const b = base as unknown as Record<string, unknown>;

  for (const [key, value] of Object.entries(target)) {
    const baseVal = b[key];
    if (typeof value === 'number' && typeof baseVal === 'number') {
      let v = baseVal + (value - baseVal) * factor;
      const bounds = BOUNDS[key as keyof PatientState];
      if (bounds) v = Math.min(bounds[1], Math.max(bounds[0], v));
      out[key] = v;
    } else if (value === true && baseVal !== true && d < FLAG_DOSE_THRESHOLD) {
      continue; // sub-clinical dose: don't switch the flag on
    } else {
      out[key] = value;
    }
  }
  return out as Partial<PatientState>;
}

export function clampVital(key: string, v: number): number {
  const b = BOUNDS[key as keyof PatientState];
  return b ? Math.min(b[1], Math.max(b[0], v)) : v;
}
