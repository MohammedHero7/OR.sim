import { PatientState, RhythmType } from '../types';

export function computeMAP(sys: number, dia: number): number {
  if (sys <= 0 || dia <= 0) return 0;
  return Math.round(dia + (sys - dia) / 3);
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function jitter(v: number, spread: number): number {
  return v + (Math.random() - 0.5) * spread * 2;
}

// Expire active effects past their duration window.
function pruneEffects(state: PatientState, elapsedSeconds: number): PatientState {
  if (!state.activeEffects.length && !state.airwayInterventions.length) return state;

  let updated = state;

  if (state.activeEffects.length) {
    const kept = state.activeEffects.filter(
      (e) => elapsedSeconds - e.startTime < e.duration
    );
    if (kept.length !== state.activeEffects.length) {
      updated = { ...updated, activeEffects: kept };
    }
  }

  // Airway interventions are one-time (no duration), so remove after they complete
  if (state.airwayInterventions.length) {
    const kept = state.airwayInterventions.filter(
      (a) => elapsedSeconds - a.startTime < a.onset
    );
    if (kept.length !== state.airwayInterventions.length) {
      updated = { ...updated, airwayInterventions: kept };
    }
  }

  return updated;
}

function rhythmHRTarget(rhythm: RhythmType, currentHR: number): number {
  switch (rhythm) {
    case 'svt': return 185;
    case 'bradycardia': return 42;
    case 'tachycardia': return 118;
    case 'vt': return 170;
    case 'afib': return clamp(currentHR, 85, 135);
    case 'asystole':
    case 'vfib':
    case 'pea':
      return 0;
    case 'paced': return 72;
    default: return 78;
  }
}

export function tickPatientState(state: PatientState, elapsedSeconds: number): PatientState {
  let next: PatientState = { ...state };
  next = pruneEffects(next, elapsedSeconds);

  // Apply gradual drug effects based on onset
  for (const effect of next.activeEffects) {
    const elapsed = elapsedSeconds - effect.startTime;
    if (elapsed < 0) continue;

    const progress = Math.min(1, elapsed / effect.onset);
    const target = effect.targetState;

    for (const key of Object.keys(target) as Array<keyof PatientState>) {
      const currentVal = next[key];
      const targetVal = target[key];

      if (typeof currentVal === 'number' && typeof targetVal === 'number') {
        const change = (targetVal - state[key]) * progress;
        next[key] = (state[key] as number + change) as any;
      } else if (typeof targetVal === 'boolean') {
        if (progress > 0) {
          next[key] = targetVal;
        }
      }
    }
  }

  // Apply gradual airway intervention effects
  for (const intervention of next.airwayInterventions) {
    const elapsed = elapsedSeconds - intervention.startTime;
    if (elapsed < 0) continue;

    const progress = Math.min(1, elapsed / intervention.onset);
    const target = intervention.targetState;

    for (const key of Object.keys(target) as Array<keyof PatientState>) {
      const currentVal = next[key];
      const targetVal = target[key];

      if (typeof currentVal === 'number' && typeof targetVal === 'number') {
        const change = (targetVal - state[key]) * progress;
        next[key] = (state[key] as number + change) as any;
      } else if (typeof targetVal === 'boolean') {
        if (progress > 0) {
          next[key] = targetVal;
        }
      }
    }
  }

  // --- Oxygenation / SpO2 dynamics ------------------------------------------
  // FRC/pre-oxygenation buys time; FiO2 helps too.
  const fio2 = clamp(next.fio2, 0.21, 1.0);
  if (next.isApneic && !next.isIntubated && !next.isMasked) {
    // Apneic, no support → desaturation.
    const base = next.preoxygenated ? 0.35 : 1.1;
    // Lower obese/low-FRC patients drop faster (approximated via pallor flag skipped).
    next.spo2 = Math.max(0, next.spo2 - base);
  } else if (next.isIntubated || next.isMasked || next.isVentilating) {
    // Supported: recover to target driven by FiO2.
    const target = 88 + fio2 * 12; // FiO2 0.21 → 90, 1.0 → 100
    next.spo2 = clamp(next.spo2 + (target - next.spo2) * 0.22, 0, 100);
  } else if (!next.isApneic) {
    // Spontaneous room air.
    const target = 94 + (fio2 - 0.21) * 7;
    next.spo2 = clamp(next.spo2 + (target - next.spo2) * 0.08, 0, 100);
  }

  // Bronchospasm bleeds SpO2 down and raises peak pressure.
  if (next.isBronchospasm) {
    next.spo2 = clamp(next.spo2 - 0.4, 0, 100);
    next.peakPressure = clamp(next.peakPressure + 1.5, 10, 60);
  } else if (next.isVentilating || next.isIntubated) {
    // Normal vent peak pressure drifts toward ~18
    next.peakPressure = clamp(next.peakPressure + (18 - next.peakPressure) * 0.1, 8, 60);
  } else {
    next.peakPressure = clamp(next.peakPressure + (0 - next.peakPressure) * 0.2, 0, 60);
  }

  // --- Cyanosis / pallor / flushing visuals ---------------------------------
  if (next.spo2 < 90) {
    next.cyanosis = clamp((90 - next.spo2) / 20, 0, 1);
  } else {
    next.cyanosis = clamp(next.cyanosis - 0.04, 0, 1);
  }
  if (next.bpSys > 0 && next.bpSys < 80) {
    next.pallor = clamp((80 - next.bpSys) / 40, 0, 1);
  } else {
    next.pallor = clamp(next.pallor - 0.04, 0, 1);
  }
  next.flushing = clamp(next.flushing - 0.01, 0, 1);

  // --- Arrest & death dynamics ----------------------------------------------
  if (next.spo2 <= 6 && !next.isArrested && next.status === 'alive') {
    next.isArrested = true;
    next.rhythm = 'asystole';
    next.hr = 0;
    next.bpSys = 0;
    next.bpDia = 0;
    next.etco2 = 0;
  }
  if (next.isArrested) {
    if (next.rhythm === 'vfib' || next.rhythm === 'vt' || next.rhythm === 'asystole' || next.rhythm === 'pea') {
      if (next.status === 'alive' && elapsedSeconds % 8 === 0) {
        next.spo2 = Math.max(0, next.spo2 - 1);
      }
    }
    if (next.spo2 <= 0) {
      next.status = 'dead';
    }
  }

  // --- EtCO2 dynamics -------------------------------------------------------
  if (next.isArrested) {
    next.etco2 = Math.max(0, next.etco2 - 1);
  } else if (next.isApneic && !next.isIntubated && !next.isVentilating) {
    next.etco2 = Math.max(0, next.etco2 - 2);
  } else if (next.isIntubated || next.isVentilating) {
    // Target depends on RR and bronchospasm
    const target = next.isBronchospasm ? 52 : clamp(40 + (14 - next.rr) * 1.4, 25, 65);
    next.etco2 = clamp(next.etco2 + (target - next.etco2) * 0.12, 0, 120);
  } else {
    const target = clamp(38 + (14 - next.rr) * 1.1, 20, 60);
    next.etco2 = clamp(next.etco2 + (target - next.etco2) * 0.06, 0, 120);
  }
  next.etco2 = Math.round(next.etco2);

  // --- Malignant Hyperthermia runaway ---------------------------------------
  if (next.temp > 38.5 && next.status === 'alive') {
    if (elapsedSeconds % 3 === 0) {
      next.etco2 = clamp(next.etco2 + 2, 0, 130);
      next.hr = clamp(next.hr + 2, 0, 200);
      next.temp = clamp(next.temp + 0.1, 30, 43);
      next.sweating = true;
    }
    if (next.temp > 41.8) {
      next.isArrested = true;
      next.rhythm = 'vfib';
      next.status = 'dead';
    }
  }

  // --- Glucose drift --------------------------------------------------------
  if (next.glucose > 0 && elapsedSeconds % 6 === 0) {
    // Gentle regression to 100
    next.glucose = Math.round(next.glucose + (100 - next.glucose) * 0.03);
    if (next.glucose < 40) {
      next.seizures = true;
    }
  }

  // --- Rhythm-specific HR clamps --------------------------------------------
  if (next.rhythm === 'asystole' || next.rhythm === 'vfib' || next.rhythm === 'pea') {
    next.hr = 0;
    next.bpSys = 0;
    next.bpDia = 0;
  }

  // --- HR drift toward rhythm target ----------------------------------------
  if (next.status === 'alive' && !next.isArrested && next.hr > 0) {
    const target = rhythmHRTarget(next.rhythm, next.hr);
    if (Math.abs(next.hr - target) > 2) {
      next.hr = Math.round(next.hr + (target - next.hr) * 0.04);
    } else {
      // small HRV noise
      next.hr = clamp(Math.round(jitter(next.hr, next.rhythm === 'afib' ? 8 : 2)), 0, 220);
    }
  }

  // --- BP drift toward target -----------------------------------------------
  if (next.status === 'alive' && !next.isArrested) {
    const isShock = next.rhythm === 'vfib' || next.rhythm === 'asystole' || next.rhythm === 'pea';
    const targetSys = isShock ? 0 : 120;
    const targetDia = isShock ? 0 : 75;
    if (next.bpSys > 0) {
      next.bpSys = Math.round(next.bpSys + (targetSys - next.bpSys) * 0.006);
      next.bpSys = clamp(jitter(next.bpSys, 1.5), 0, 260);
    }
    if (next.bpDia > 0) {
      next.bpDia = Math.round(next.bpDia + (targetDia - next.bpDia) * 0.006);
      next.bpDia = clamp(jitter(next.bpDia, 1.0), 0, 160);
    }
  }

  // --- BIS drift back toward wake ------------------------------------------
  const hasHypnotic = next.activeEffects.some((e) =>
    ['propofol', 'ketamine', 'etomidate', 'midazolam', 'sevoflurane', 'isoflurane', 'dexmedetomidine'].includes(e.drug.toLowerCase())
  );
  if (!hasHypnotic && next.bis > 0 && next.bis < 96) {
    next.bis = clamp(next.bis + 0.4, 0, 98);
  }

  // --- TOF recovery from nondepolarizing paralytic -------------------------
  const hasParalytic = next.activeEffects.some((e) =>
    ['rocuronium', 'vecuronium', 'cisatracurium', 'succinylcholine'].includes(e.drug.toLowerCase())
  );
  if (!hasParalytic && next.tof < 4 && elapsedSeconds % 4 === 0) {
    next.tof = clamp(next.tof + 1, 0, 4);
    if (next.tof >= 3) next.isParalyzed = false;
  }

  // --- Fasciculations clear after ~40s -------------------------------------
  if (next.fasciculations) {
    const succEffect = next.activeEffects.find((e) => e.drug.toLowerCase() === 'succinylcholine');
    if (!succEffect || elapsedSeconds - succEffect.startTime > 40) {
      next.fasciculations = false;
    }
  }

  // --- Pupils -> opioids pinpoint, arrest dilated --------------------------
  const hasOpioid = next.activeEffects.some((e) =>
    ['fentanyl', 'morphine', 'remifentanil', 'hydromorphone'].includes(e.drug.toLowerCase())
  );
  let pupilTarget = 3.5;
  if (hasOpioid) pupilTarget = 2;
  if (next.isArrested || next.status === 'dead') pupilTarget = 7;
  if (next.activeEffects.some((e) => e.drug.toLowerCase() === 'atropine' || e.drug.toLowerCase() === 'epinephrine')) pupilTarget = 6;
  next.pupilSize = clamp(next.pupilSize + (pupilTarget - next.pupilSize) * 0.08, 1, 8);

  // --- Sweating in hyperthermia / pain / sympathetic surge ----------------
  next.sweating = next.temp > 38.2 || next.hr > 130;

  // --- Force integer display values (no decimal noise on monitor) -----------
  next.bpSys = Math.round(next.bpSys);
  next.bpDia = Math.round(next.bpDia);
  next.hr = Math.round(next.hr);
  next.spo2 = Math.round(next.spo2);
  next.rr = Math.round(next.rr);
  next.bis = Math.round(next.bis);

  // --- MAP recalculation ----------------------------------------------------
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
    peaked_t: 'HYPER-K',
    st_elevation: 'ST ELEV',
    afib: 'A-FIB',
    pea: 'PEA',
    paced: 'PACED',
  };
  return labels[rhythm] ?? rhythm.toUpperCase();
}

export function getAlertLevel(state: PatientState): 'critical' | 'warning' | 'normal' {
  if (
    state.spo2 < 85 ||
    (state.bpSys > 0 && state.bpSys < 70) ||
    state.hr > 150 ||
    (state.hr > 0 && state.hr < 40) ||
    state.isArrested ||
    state.temp > 40 ||
    state.rhythm === 'vfib' ||
    state.rhythm === 'vt' ||
    state.rhythm === 'asystole' ||
    state.rhythm === 'pea'
  ) {
    return 'critical';
  }
  if (
    state.spo2 < 94 ||
    state.bpSys < 90 ||
    state.bpSys > 165 ||
    state.hr > 120 ||
    state.hr < 50 ||
    state.etco2 > 50 ||
    (state.etco2 < 28 && state.etco2 > 0) ||
    state.temp > 38.3 ||
    state.temp < 35 ||
    state.peakPressure > 35 ||
    state.glucose < 70 ||
    state.glucose > 200
  ) {
    return 'warning';
  }
  return 'normal';
}
