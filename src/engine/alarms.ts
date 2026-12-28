import { AlarmLimits, AlarmPriority, PatientState } from '../types';

/** The vital sign an alarm belongs to, so the monitor can flag its number. */
export type AlarmSource = 'rhythm' | 'hr' | 'bp' | 'spo2' | 'etco2';

export interface ActiveAlarm {
  source: AlarmSource;
  priority: Extract<AlarmPriority, 'medium' | 'high'>;
  message: string;
}

const LETHAL_RHYTHMS: Partial<Record<PatientState['rhythm'], string>> = {
  vfib: 'Ventricular fibrillation',
  asystole: 'Asystole',
  pea: 'Pulseless electrical activity',
};

/**
 * Every alarm the monitor should be showing, high priority first. The alarm
 * sound, the banner and the flashing numbers all come from this one list, so
 * they can't disagree.
 */
export function activeAlarms(s: PatientState, limits: AlarmLimits): ActiveAlarm[] {
  const alarms: ActiveAlarm[] = [];
  const add = (source: AlarmSource, priority: ActiveAlarm['priority'], message: string) =>
    alarms.push({ source, priority, message });

  if (LETHAL_RHYTHMS[s.rhythm]) add('rhythm', 'high', LETHAL_RHYTHMS[s.rhythm]!);
  else if (s.isArrested || s.status === 'dead') add('rhythm', 'high', 'Cardiac arrest');

  const spo2 = Math.round(s.spo2);
  if (s.spo2 < 85) add('spo2', 'high', `SpO₂ ${spo2}, critically low`);
  else if (s.spo2 < limits.spo2Low) add('spo2', 'medium', `SpO₂ ${spo2}, below ${limits.spo2Low}`);

  const sys = Math.round(s.bpSys);
  if (s.bpSys < 60) add('bp', 'high', `Systolic BP ${sys}, critically low`);
  else if (s.bpSys < limits.bpSysLow) add('bp', 'medium', `Systolic BP ${sys}, below ${limits.bpSysLow}`);
  else if (s.bpSys > limits.bpSysHigh) add('bp', 'medium', `Systolic BP ${sys}, above ${limits.bpSysHigh}`);

  const hr = Math.round(s.hr);
  if (s.hr < limits.hrLow) add('hr', 'medium', `HR ${hr}, below ${limits.hrLow}`);
  else if (s.hr > limits.hrHigh) add('hr', 'medium', `HR ${hr}, above ${limits.hrHigh}`);

  const etco2 = Math.round(s.etco2);
  if (s.etco2 < limits.etco2Low) add('etco2', 'medium', `EtCO₂ ${etco2}, below ${limits.etco2Low}`);
  else if (s.etco2 > limits.etco2High) add('etco2', 'medium', `EtCO₂ ${etco2}, above ${limits.etco2High}`);

  return alarms.sort((a, b) => Number(b.priority === 'high') - Number(a.priority === 'high'));
}

export function highestPriority(alarms: ActiveAlarm[]): AlarmPriority {
  if (alarms.some((a) => a.priority === 'high')) return 'high';
  return alarms.length ? 'medium' : 'none';
}
