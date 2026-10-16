import { PatientState } from '../types';

/** Healthy awake adult — only the fields the tests care about are meaningful. */
export const baseState = {
  hr: 78, bpSys: 122, bpDia: 78, map: 93, spo2: 99, etco2: 38, rr: 14, bis: 97,
  tof: 4, tofRatio: 1, nmbType: null, temp: 37, glucose: 105,
  isApneic: false, isParalyzed: false, isArrested: false, isBronchospasm: false,
  isIntubated: false, isMasked: false, isVentilating: false,
  rhythm: 'nsr', stSegment: 0, fasciculations: false, seizures: false,
  svr: 1000, sv: 70, peakPressure: 0, co: 5.5, cvp: 4, icp: 10, cpp: 80,
  isLaryngospasm: false, isAutoregulationBroken: false, status: 'alive', fio2: 0.21,
  cyanosis: 0, pallor: 0, flushing: 0, sweating: false, pupilSize: 4, preoxygenated: false,
  activeEffects: [], airwayInterventions: [],
  ventMode: 'VC', ventRR: 12, ventTV: 450, ventPinsp: 15, ventPEEP: 5, ventIE: 2,
  etSevoflurane: 0, etIsoflurane: 0, etDesflurane: 0, etN2O: 0,
} as unknown as PatientState;

export const withState = (p: Partial<PatientState>): PatientState => ({ ...baseState, ...p });
