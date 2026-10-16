import { describe, expect, it } from 'vitest';
import { tickPatientState } from '../engine/physiologyEngine';
import { withState } from './helpers';

const run = (s: ReturnType<typeof withState>, secs: number) => {
  let st = s;
  for (let t = 1; t <= secs; t++) st = tickPatientState(st, t);
  return st;
};

describe('baseline drift', () => {
  it('a hypertensive patient stays hypertensive, not pulled to 120/75', () => {
    const st = run(withState({ bpSys: 175, bpDia: 100, svr: 1700, baselineBpSys: 175, baselineBpDia: 100 }), 120);
    expect(st.bpSys).toBeGreaterThan(160);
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
