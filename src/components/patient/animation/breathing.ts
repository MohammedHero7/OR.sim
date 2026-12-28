/* How the chest should move right now, from the simulator's own numbers. */
import type { PatientState } from '../../../types';
import type { Device } from './sequences';

export type BreathSource = 'none' | 'spontaneous' | 'ventilator' | 'bag';

export interface BreathPattern {
  source: BreathSource;
  /** Breaths per minute; 0 when the chest is still. */
  rate: number;
  /** Chest rise; 1 is a normal breath, below 0 the chest sinks. */
  depth: number;
  /** Share of each cycle spent breathing in. */
  inspiration: number;
}

type BreathState = Pick<PatientState,
  'isArrested' | 'isApneic' | 'isVentilating' | 'isIntubated' | 'isMasked' | 'isParalyzed' | 'isBronchospasm' | 'isLaryngospasm' |
  'rr' | 'ventRR' | 'ventTV' | 'ventPinsp' | 'ventIE' | 'ventMode' | 'status'>;

const STILL: BreathPattern = { source: 'none', rate: 0, depth: 0, inspiration: 0.35 };
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function breathPattern(s: BreathState, device: Device): BreathPattern {
  if (s.status === 'dead') return STILL;
  const secured = device === 'tube' || device === 'cric';
  // A narrowed airway lets less air in and out, and slows breathing out.
  const tight = s.isBronchospasm ? 0.5 : 1;
  if (secured && s.isVentilating) {
    const size = s.ventMode === 'VC' || s.ventMode === 'SIMV' ? s.ventTV / 480 : s.ventPinsp / 16;
    return { source: 'ventilator', rate: clamp(s.ventRR, 0, 60), depth: clamp(size, 0.2, 1.6) * tight, inspiration: 1 / (1 + clamp(s.ventIE, 0.5, 5)) };
  }
  // Closed cords: effort draws the chest in instead of filling it.
  if (s.isLaryngospasm && !s.isArrested && !s.isParalyzed) return { source: 'spontaneous', rate: 22, depth: -0.4, inspiration: 0.4 };
  if (device === 'bag') return { source: 'bag', rate: 12, depth: (s.isLaryngospasm ? 0.1 : 1) * tight, inspiration: 0.34 };
  if (s.isArrested || s.isApneic || s.rr <= 0) return STILL;
  // Slow breathing here comes from sedation or opioids, so it is shallow too.
  const shallow = s.rr < 10 ? 0.55 : 1;
  return { source: 'spontaneous', rate: clamp(s.rr, 1, 60), depth: 0.75 * shallow * tight, inspiration: s.isBronchospasm ? 0.25 : 0.38 };
}

/** Lung volume from 0 to 1 at `phase` (0 to 1) of one breath. */
export function breathVolume(phase: number, inspiration: number): number {
  if (phase < inspiration) {
    const x = phase / inspiration;
    return x * x * (3 - 2 * x);
  }
  // Passive emptying: fast, then slow, and back to exactly 0 by the end.
  const x = (phase - inspiration) / (1 - inspiration);
  const k = 4.2;
  return (Math.exp(-k * x) - Math.exp(-k)) / (1 - Math.exp(-k));
}
