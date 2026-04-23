import { PatientState, RhythmType } from '../types';

export function computeMAP(sys: number, dia: number): number {
  return Math.round(dia + (sys - dia) / 3);
}

export function tickPatientState(state: PatientState, elapsedSeconds: number): PatientState {
  let next = { ...state };

  // SpO2 dynamics during apnea
  if (next.isApneic && !next.isIntubated && !next.isMasked) {
    const dropRate = next.preoxygenated ? 0.4 : 1.2;
    next.spo2 = Math.max(0, next.spo2 - dropRate);
  } else if (next.isIntubated || next.isMasked) {
    next.spo2 = Math.min(100, next.spo2 + 0.5);
  }

  // Cyanosis correlates with SpO2
  if (next.spo2 < 90) {
    next.cyanosis = Math.min(1, (90 - next.spo2) / 20);
  } else {
    next.cyanosis = Math.max(0, next.cyanosis - 0.05);
  }

  // Death criteria
  if (next.spo2 <= 0 || next.isArrested) {
    if (elapsedSeconds % 10 === 0) {
      // Gradual deterioration if arrest
      next.spo2 = Math.max(0, next.spo2 - 2);
    }
  }

  if (next.spo2 <= 5 && !next.isArrested && !next.isIntubated) {
    next.isArrested = true;
    next.rhythm = 'asystole';
    next.status = 'dead';
    next.hr = 0;
    next.bpSys = 0;
    next.bpDia = 0;
    next.etco2 = 0;
  }

  // EtCO2 dynamics
  if (next.isApneic && !next.isIntubated) {
    next.etco2 = 0;
  } else if (next.isArrested) {
    next.etco2 = 0;
  } else if (next.isIntubated) {
    const target = 38;
    next.etco2 = next.etco2 + (target - next.etco2) * 0.05;
    next.etco2 = Math.round(next.etco2);
  }

  // MH progression
  if (next.temp > 38.5 && elapsedSeconds % 5 === 0) {
    next.etco2 = Math.min(120, next.etco2 + 2);
    next.hr = Math.min(160, next.hr + 3);
    next.temp = Math.min(42.5, next.temp + 0.1);
    if (next.temp > 41.5) {
      next.isArrested = true;
      next.rhythm = 'vfib';
      next.status = 'dead';
    }
  }

  // Rhythm-specific HR
  if (next.rhythm === 'asystole') next.hr = 0;
  if (next.rhythm === 'vfib') next.hr = 0;

  // MAP recalculation
  next.map = computeMAP(next.bpSys, next.bpDia);

  // Mild HR drift toward baseline when no active effects
  if (next.status === 'alive' && !next.isArrested && next.hr > 0) {
    const targetHR = next.rhythm === 'svt' ? 185 :
      next.rhythm === 'bradycardia' ? 38 :
      next.rhythm === 'tachycardia' ? 115 : 80;

    if (Math.abs(next.hr - targetHR) > 5) {
      next.hr = next.hr + (targetHR - next.hr) * 0.01;
      next.hr = Math.round(next.hr);
    }
  }

  // Mild BP drift
  if (next.status === 'alive' && !next.isArrested) {
    const targetSys = next.rhythm === 'vfib' ? 0 :
      next.rhythm === 'asystole' ? 0 : 120;
    const targetDia = next.rhythm === 'vfib' ? 0 :
      next.rhythm === 'asystole' ? 0 : 75;

    if (next.bpSys > 0 && Math.abs(next.bpSys - targetSys) > 10) {
      next.bpSys = next.bpSys + (targetSys - next.bpSys) * 0.008;
      next.bpSys = Math.round(next.bpSys);
    }
    if (next.bpDia > 0 && Math.abs(next.bpDia - targetDia) > 8) {
      next.bpDia = next.bpDia + (targetDia - next.bpDia) * 0.008;
      next.bpDia = Math.round(next.bpDia);
    }
  }

  // BIS drift toward wake state if no drugs active
  if (next.activeEffects.length === 0 && next.bis < 95 && next.bis > 0) {
    next.bis = Math.min(98, next.bis + 0.3);
  }

  // Clear fasciculations after 60s
  if (next.fasciculations && elapsedSeconds % 60 === 0) {
    next.fasciculations = false;
  }

  next.map = computeMAP(next.bpSys, next.bpDia);

  return next;
}

export function applyMedicationEffect(
  state: PatientState,
  partial: Partial<PatientState>
): PatientState {
  const next = { ...state, ...partial };
  next.map = computeMAP(next.bpSys, next.bpDia);
  return next;
}

export function getRhythmLabel(rhythm: RhythmType): string {
  const labels: Record<RhythmType, string> = {
    nsr: 'NSR',
    bradycardia: 'BRADY',
    tachycardia: 'TACHY',
    vfib: 'V-FIB',
    asystole: 'ASYS',
    svt: 'SVT',
    vt: 'V-TACH',
    peaked_t: 'PEAKED-T',
    st_elevation: 'ST ELEV',
  };
  return labels[rhythm] ?? rhythm.toUpperCase();
}

export function getAlertLevel(state: PatientState): 'critical' | 'warning' | 'normal' {
  if (
    state.spo2 < 85 ||
    state.bpSys < 70 ||
    state.hr > 150 ||
    state.hr < 40 ||
    state.isArrested ||
    state.rhythm === 'vfib' ||
    state.rhythm === 'asystole'
  ) {
    return 'critical';
  }
  if (
    state.spo2 < 95 ||
    state.bpSys < 90 ||
    state.bpSys > 160 ||
    state.hr > 120 ||
    state.hr < 50 ||
    state.etco2 > 50 ||
    state.etco2 < 25 ||
    state.temp > 38.5
  ) {
    return 'warning';
  }
  return 'normal';
}
