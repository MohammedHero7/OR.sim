import { PatientState } from '../types';

// Constants from the guide
export const SAMPLE_HZ = { ECG: 500, ABP: 125, PLETH: 125, CO2: 62.5 }; 
export const SWEEP_MM_S = { ECG: 25, ABP: 25, PLETH: 25, CO2: 12.5 };
export const MM_PER_MV = 10;
export const PX_PER_MM = 4; // Adjust based on container

export interface WaveformPoint {
  value: number;
  time: number;
}

// ----- ECG: Gaussian Summation (Realistic Spike) -----
const PQRST = [
  { theta: -0.6, a: 0.15, b: 0.05 }, // P
  { theta: -0.1, a: -0.2, b: 0.02 }, // Q
  { theta: 0.0, a: 1.5, b: 0.02 },  // R
  { theta: 0.1, a: -0.4, b: 0.02 },  // S
  { theta: 0.6, a: 0.35, b: 0.12 },  // T
];

export function generateECG(theta: number, state: PatientState): number {
  if (state.rhythm === 'asystole' || state.isArrested) return (Math.random() - 0.5) * 0.02;
  if (state.rhythm === 'vfib') return 0.3 * (Math.sin(theta * 4) + Math.sin(theta * 7.1)) + (Math.random() - 0.5) * 0.1;
  
  if (state.rhythm === 'vt') {
    const d = (theta) % (2 * Math.PI);
    const diff = d > Math.PI ? d - 2 * Math.PI : (d < -Math.PI ? d + 2 * Math.PI : d);
    return 1.4 * Math.exp(-Math.pow(diff / 0.4, 2));
  }

  let z = 0;
  const dTheta = theta % (2 * Math.PI);
  
  for (const g of PQRST) {
    let d = (dTheta - g.theta) % (2 * Math.PI);
    if (d > Math.PI) d -= 2 * Math.PI;
    if (d < -Math.PI) d += 2 * Math.PI;

    let amp = g.a;
    if (state.rhythm === 'afib' && g.theta < -0.3) amp = 0; // No P wave
    
    // Simple Gaussian spike
    z += amp * Math.exp(-(d * d) / (2 * g.b * g.b));
  }

  if (state.rhythm === 'afib') z += (Math.random() - 0.5) * 0.1; // Baseline jitter
  if (state.stSegment !== 0) {
    let d = (dTheta - 0.3) % (2 * Math.PI);
    if (d > Math.PI) d -= 2 * Math.PI;
    z += (state.stSegment / 10) * Math.exp(-(d * d) / 0.1);
  }

  return z / 1.5;
}

// ----- SpO2: Pulsatile wave -----
export function generatePLETH(theta: number, state: PatientState): number {
  if (state.spo2 < 10 || state.isArrested) return (Math.random() - 0.5) * 0.05;
  
  const d = theta % (2 * Math.PI);
  // Systolic + Diastolic Peaks
  const val = 0.8 * Math.exp(-Math.pow((d - 0.5) / 0.3, 2)) + 
              0.3 * Math.exp(-Math.pow((d - 1.2) / 0.4, 2));
  return val;
}

// ----- ABP: Windkessel + Rise -----
export function generateABP(tBeat: number, state: PatientState): number {
  if (state.isArrested) return state.bpDia + (Math.random() - 0.5) * 1;
  
  const SysT = 0.12; // Sharp systolic upstroke
  const Psys = state.bpSys;
  const Pdia = state.bpDia;
  const Pnotch = Pdia + (Psys - Pdia) * 0.35;
  const RC = 0.7; // Decay

  // Upstroke
  if (tBeat < SysT) {
    return Pdia + (Psys - Pdia) * (tBeat / SysT);
  }
  // Systolic collapse to notch
  const scale = (60 / Math.max(state.hr, 40));
  const notchTime = 0.35 * scale;
  
  if (tBeat < notchTime) {
    const t = (tBeat - SysT) / (notchTime - SysT);
    return Psys - (Psys - Pnotch) * Math.pow(t, 2);
  }
  
  // Diastolic decay
  return Pdia + (Pnotch - Pdia) * Math.exp(-(tBeat - notchTime) / RC);
}

// ----- CO2: Exhalation Plateau -----
export function generateCO2(tBreath: number, state: PatientState): number {
  const pA = state.etco2;
  const cycle = 60 / Math.max(state.rr, 4);
  const expBegin = 0.1 * cycle;
  const expEnd = 0.5 * cycle;

  if (tBreath < expBegin) return 0; // Inhalation
  if (tBreath < expEnd) {
    // Exhalation rise + plateau
    const t = (tBreath - expBegin) / (expEnd - expBegin);
    return pA * (1 - Math.exp(-t * 10)); // Sharp rise then flat
  }
  // Inspiratory washout
  const t = (tBreath - expEnd) / (cycle - expEnd);
  return pA * Math.exp(-t * 15);
}

