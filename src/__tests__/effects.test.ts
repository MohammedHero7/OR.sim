import { describe, expect, it } from 'vitest';
import { ActiveEffect } from '../types';
import { effectEnvelope, releaseEffect, splitEffect } from '../engine/effects';
import { tickPatientState } from '../engine/physiologyEngine';
import { getMedById } from '../data/pharmacology';
import { withState } from './helpers';

const mk = (over: Partial<ActiveEffect> = {}): ActiveEffect => ({
  id: 'x', drug: 'test', effect: 'test', startTime: 0, onset: 30, duration: 300,
  magnitude: 1, targetState: {}, ...over,
});

describe('effectEnvelope', () => {
  it('rises, holds, falls and ends at zero', () => {
    const e = mk();
    expect(effectEnvelope(e, 0)).toBe(0);
    expect(effectEnvelope(e, 15)).toBeCloseTo(0.5);
    expect(effectEnvelope(e, 100)).toBe(1);
    expect(effectEnvelope(e, 180)).toBe(1);
    expect(effectEnvelope(e, 240)).toBeCloseTo(0.5, 1);
    expect(effectEnvelope(e, 300)).toBe(0);
  });

  it('releaseEffect makes the effect wear off from where it is', () => {
    const r = releaseEffect(mk(), 100, 40);
    expect(effectEnvelope(r, 100)).toBe(1);
    expect(effectEnvelope(r, 120)).toBeCloseTo(0.5);
    expect(effectEnvelope(r, 140)).toBe(0);
  });
});

describe('splitEffect', () => {
  it('separates numeric deltas from flags', () => {
    const { delta, flags } = splitEffect(withState({ bis: 97 }), { bis: 42, isApneic: true });
    expect(delta).toEqual({ bis: -55 });
    expect(flags).toEqual({ isApneic: true });
  });
});

/** Give a drug the way the app does: delta effect starting at t=0. */
function give(state: ReturnType<typeof withState>, id: string, start = 0) {
  const med = getMedById(id)!;
  const { delta, flags } = splitEffect(state, med.effects(state, 'slow', 1));
  const eff: ActiveEffect = {
    id: `${id}-${start}`, drug: id, effect: med.name, startTime: start,
    onset: med.onset, duration: med.duration, magnitude: 1,
    targetState: flags, delta, applied: {},
  };
  return { ...state, activeEffects: [...state.activeEffects, eff] };
}
const run = (s: ReturnType<typeof withState>, from: number, to: number) => {
  let st = s;
  for (let t = from; t <= to; t++) st = tickPatientState(st, t);
  return st;
};

describe('drug time-course in the engine', () => {
  it('propofol lowers BIS, then BIS recovers after it wears off', () => {
    let s = give(withState({ baselineBpSys: 122, baselineBpDia: 78 }), 'propofol');
    s = run(s, 1, 120);
    expect(s.bis).toBeLessThan(60);
    s = run(s, 121, 900);
    expect(s.bis).toBeGreaterThan(85);
    expect(s.activeEffects.length).toBe(0);
  });

  it('BP stays down while the drug is active, then recovers', () => {
    let s = give(withState({ baselineBpSys: 122, baselineBpDia: 78 }), 'phenylephrine');
    s = run(s, 1, 120);
    const during = s.bpSys;
    expect(during).toBeGreaterThan(135);
    s = run(s, 121, 800);
    expect(s.bpSys).toBeLessThan(during - 10);
  });

  it('two doses stack', () => {
    const one = run(give(withState({ baselineBpSys: 122, baselineBpDia: 78 }), 'fentanyl'), 1, 300);
    let two = give(withState({ baselineBpSys: 122, baselineBpDia: 78 }), 'fentanyl');
    two = give(two, 'fentanyl');
    two = run(two, 1, 300);
    expect(two.rr).toBeLessThan(one.rr);
  });
});
