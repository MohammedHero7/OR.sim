import { describe, expect, it } from 'vitest';
import { MEDICATIONS, getMedById } from '../data/pharmacology';
import { withState } from './helpers';

describe('medication table', () => {
  it('has unique ids', () => {
    const ids = MEDICATIONS.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('every effect function runs on a baseline patient without NaN', () => {
    for (const m of MEDICATIONS) {
      for (const speed of ['fast', 'slow'] as const) {
        const eff = m.effects(withState({}), speed, 1);
        for (const [k, v] of Object.entries(eff)) {
          if (typeof v === 'number') expect(Number.isFinite(v), `${m.id}.${k}`).toBe(true);
        }
      }
    }
  });
});

describe('clinical rules', () => {
  const eff = (id: string, s = {}) => getMedById(id)!.effects(withState(s), 'slow', 1);

  it('amiodarone does not convert VF (needs a shock)', () => {
    expect(eff('amiodarone', { rhythm: 'vfib' }).rhythm).toBe('vfib');
    expect(eff('amiodarone', { rhythm: 'vt' }).rhythm).toBe('nsr');
  });

  it('neostigmine cannot reverse a deep block', () => {
    const deep = eff('neostigmine', { tof: 0, isParalyzed: true });
    expect(deep.tof).toBe(0);
    expect(deep.isParalyzed).toBe(true);
    const shallow = eff('neostigmine', { tof: 2, isParalyzed: true });
    expect(shallow.tof).toBe(4);
    expect(shallow.isParalyzed).toBe(false);
  });

  it('neostigmine slows the heart; glycopyrrolate and atropine speed it', () => {
    expect(eff('neostigmine').hr!).toBeLessThan(78);
    expect(eff('glycopyrrolate').hr!).toBeGreaterThan(78);
    expect(eff('atropine').hr!).toBeGreaterThan(78);
  });

  it('phenylephrine raises BP with reflex bradycardia', () => {
    const e = eff('phenylephrine');
    expect(e.bpSys!).toBeGreaterThan(122);
    expect(e.hr!).toBeLessThan(78);
  });

  it('succinylcholine and propofol cause apnea; ketamine does not', () => {
    expect(eff('succinylcholine').isApneic).toBe(true);
    expect(eff('propofol').isApneic).toBe(true);
    expect(eff('ketamine').isApneic).toBeUndefined();
  });
});
