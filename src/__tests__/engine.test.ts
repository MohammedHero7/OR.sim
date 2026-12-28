import { describe, expect, it } from 'vitest';
import { tickPatientState } from '../engine/physiologyEngine';
import type { PatientState } from '../types';
import { withState } from './helpers';

const run = (s: ReturnType<typeof withState>, secs: number) => {
  let st = s;
  for (let t = 1; t <= secs; t++) st = tickPatientState(st, t);
  return st;
};

describe('baseline drift', () => {
  it('a hypertensive patient stays hypertensive, not pulled to 120/75', () => {
    const st = run(withState({ bpSys: 175, bpDia: 100, svr: 1700, baselineBpSys: 175, baselineBpDia: 100 }), 120);
    expect(st.bpSys).toBeGreaterThan(150);
  });

  it('without a baseline, BP drifts toward a healthy adult 120/75', () => {
    const st = run(withState({ bpSys: 160, bpDia: 95, svr: 1295 }), 300);
    expect(st.bpSys).toBeLessThan(150);
  });

  it('heart rate settles on the patient baseline in sinus rhythm', () => {
    const st = run(withState({ hr: 100, baselineHr: 60 }), 240);
    expect(st.hr).toBeLessThan(80);
  });
});

describe('airway and resuscitation actions', () => {
  const run = (type: string, onset: number, targetState: Partial<PatientState>, start: Partial<PatientState> = {}) => {
    let s = withState({ ...start, airwayInterventions: [{ id: 'a', type, startTime: 10, onset, targetState }] });
    for (let t = 11; t <= 10 + onset; t++) s = tickPatientState(s, t);
    return s;
  };

  it('one-second actions take effect', () => {
    expect(run('mask_ventilate', 1, { isMasked: true, isApneic: false }, { isApneic: true }).isMasked).toBe(true);
    expect(run('extubate', 1, { isIntubated: false }, { isIntubated: true }).isIntubated).toBe(false);
    expect(run('defibrillate', 1, { rhythm: 'nsr', isArrested: false, hr: 62 }, { rhythm: 'vfib', isArrested: true, hr: 0 })).toMatchObject({ rhythm: 'nsr', isArrested: false });
  });

  it('longer actions reach their full value, then end', () => {
    const s = run('preoxygenate', 2, { fio2: 1 }, { fio2: 0.21 });
    expect(s.fio2).toBeCloseTo(1, 5);
    expect(s.airwayInterventions).toHaveLength(0);
  });
});
