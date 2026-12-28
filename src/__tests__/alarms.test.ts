import { describe, expect, it } from 'vitest';
import { activeAlarms, highestPriority } from '../engine/alarms';
import { AlarmLimits } from '../types';
import { withState } from './helpers';

const limits: AlarmLimits = {
  hrLow: 40, hrHigh: 140, bpSysLow: 90, bpSysHigh: 180, spo2Low: 94, etco2Low: 25, etco2High: 50,
};

describe('activeAlarms', () => {
  it('is quiet for a healthy patient', () => {
    expect(activeAlarms(withState({}), limits)).toEqual([]);
    expect(highestPriority([])).toBe('none');
  });

  it('raises a medium alarm just past a limit and a high one when critical', () => {
    expect(activeAlarms(withState({ spo2: 94 }), limits)).toEqual([]);
    expect(activeAlarms(withState({ spo2: 93 }), limits)[0]).toMatchObject({ source: 'spo2', priority: 'medium' });
    expect(activeAlarms(withState({ spo2: 84 }), limits)[0]).toMatchObject({ source: 'spo2', priority: 'high' });
    expect(activeAlarms(withState({ bpSys: 85 }), limits)[0]).toMatchObject({ source: 'bp', priority: 'medium' });
    expect(activeAlarms(withState({ bpSys: 59 }), limits)[0]).toMatchObject({ source: 'bp', priority: 'high' });
  });

  it('puts high priority alarms first', () => {
    const alarms = activeAlarms(withState({ hr: 150, etco2: 60, bpSys: 50 }), limits);
    expect(alarms.map((a) => a.priority)).toEqual(['high', 'medium', 'medium']);
    expect(highestPriority(alarms)).toBe('high');
  });

  it('treats a pulseless rhythm as high priority', () => {
    expect(highestPriority(activeAlarms(withState({ rhythm: 'vfib' }), limits))).toBe('high');
    expect(highestPriority(activeAlarms(withState({ isArrested: true }), limits))).toBe('high');
  });
});
