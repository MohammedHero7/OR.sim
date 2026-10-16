import { PatientState, RhythmType } from '../types';
import { effectEnvelope, wantedAmount } from './effects';
import { clampVital } from './doseScaling';

export function computeMAP(sys: number, dia: number): number {
  if (sys <= 0 || dia <= 0) return 0;
  return Math.round(dia + (sys - dia) / 3);
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

// Round randomly up/down so tiny per-tick drifts (<0.5) still accumulate on average
// instead of being rounded away to nothing.
function stochasticRound(v: number): number {
  const f = Math.floor(v);
  return Math.random() < v - f ? f + 1 : f;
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

// Apply a partial target state with linear progress.
// Numeric fields ramp from base toward target; non-numeric fields snap as soon as progress > 0.
function applyTargetState(
  next: PatientState,
  base: PatientState,
  target: Record<string, unknown>,
  progress: number
): void {
  const n = next as unknown as Record<string, unknown>;
  const b = base as unknown as Record<string, unknown>;
  for (const key of Object.keys(target)) {
    const targetVal = target[key];
    const baseVal = b[key];
    if (typeof targetVal === 'number' && typeof baseVal === 'number') {
      n[key] = baseVal + (targetVal - baseVal) * progress;
    } else if (progress > 0) {
      n[key] = targetVal;
    }
  }
}

function rhythmHRTarget(rhythm: RhythmType, currentHR: number, baselineHr = 78): number {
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
    default: return baselineHr;
  }
}

export function tickPatientState(state: PatientState, elapsedSeconds: number): PatientState {
  let next: PatientState = { ...state };

  // Drug effects with a time-course: apply only the *change* in each effect's
  // envelope this tick, so drugs stack and wear off. `offsets` is the total drug
  // contribution currently in force; baseline-seeking dynamics below aim at
  // (baseline + offset) so they hold the effect rather than erode it.
  const offsets: Record<string, number> = {};
  const n0 = next as unknown as Record<string, number>;
  next.activeEffects = next.activeEffects.map((effect) => {
    if (!effect.delta) return effect;
    const env = effectEnvelope(effect, elapsedSeconds);
    const applied = { ...(effect.applied ?? {}) };
    let changed = false;
    for (const [key, d] of Object.entries(effect.delta)) {
      const want = wantedAmount(key, d, env);
      const step = want - (applied[key] ?? 0);
      if (step !== 0 && typeof n0[key] === 'number') {
        n0[key] = clampVital(key, n0[key] + step);
        applied[key] = want;
        changed = true;
      }
      offsets[key] = (offsets[key] ?? 0) + d * env;
    }
    return changed ? { ...effect, applied } : effect;
  });
  next = pruneEffects(next, elapsedSeconds);

  // Flags / legacy absolute-target effects
  for (const effect of next.activeEffects) {
    const elapsed = elapsedSeconds - effect.startTime;
    if (elapsed < 0) continue;

    const progress = Math.min(1, elapsed / Math.max(1, effect.onset));
    applyTargetState(next, state, effect.targetState as Record<string, unknown>, progress);
  }

  // Apply gradual airway intervention effects
  for (const intervention of next.airwayInterventions) {
    const elapsed = elapsedSeconds - intervention.startTime;
    if (elapsed < 0) continue;

    const progress = Math.min(1, elapsed / Math.max(1, intervention.onset));
    applyTargetState(next, state, intervention.targetState as Record<string, unknown>, progress);
  }

  // --- Oxygenation / SpO2 dynamics ------------------------------------------
  // FRC/pre-oxygenation buys time; FiO2 helps too.
  const fio2 = clamp(next.fio2, 0.21, 1.0);
  if (next.isLaryngospasm) {
    // Glottic closure: no gas exchange even if mask/BVM is held — desat fast.
    const base = next.preoxygenated ? 0.6 : 1.5;
    next.spo2 = Math.max(0, next.spo2 - base);
    next.peakPressure = clamp(next.peakPressure + 3, 10, 70);
  } else if (next.isApneic && !next.isIntubated && !next.isMasked) {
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
  } else if (next.isLaryngospasm) {
    // No gas movement → no exhaled CO2 reaching the sampler
    next.etco2 = Math.max(0, next.etco2 - 3);
  } else if (next.isApneic && !next.isIntubated && !next.isVentilating) {
    next.etco2 = Math.max(0, next.etco2 - 2);
  } else if (next.isVentilating && next.isIntubated) {
    // ETCO2 driven by minute ventilation: MV = RR × TV (ml). Higher MV → lower ETCO2.
    // Use ventilator's own RR/TV when ventilating.
    const mv = next.ventRR * (next.ventMode === 'VC' ? next.ventTV : Math.max(250, next.ventPinsp * 30));
    // Target: 40 mmHg @ MV ~ 5000 (RR12 × TV ~420). Drift inverse to MV.
    const baseTarget = clamp(40 + (5000 - mv) / 120, 18, 75);
    const target = next.isBronchospasm ? Math.max(baseTarget, 50) : baseTarget;
    next.etco2 = clamp(next.etco2 + (target - next.etco2) * 0.18, 0, 120);
    // Sync displayed RR with vent setting
    next.rr = next.ventRR;
  } else if (next.isIntubated) {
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
    const target = rhythmHRTarget(next.rhythm, next.hr, next.baselineHr) + (offsets.hr ?? 0);
    if (Math.abs(next.hr - target) > 2) {
      next.hr = next.hr + stochasticRound((target - next.hr) * 0.04);
    } else {
      // small HRV noise
      next.hr = clamp(Math.round(jitter(next.hr, next.rhythm === 'afib' ? 8 : 2)), 0, 220);
    }
  }

  // --- BP drift toward target -----------------------------------------------
  if (next.status === 'alive' && !next.isArrested) {
    const isShock = next.rhythm === 'vfib' || next.rhythm === 'asystole' || next.rhythm === 'pea';
    const targetSys = isShock ? 0 : (next.baselineBpSys ?? 120) + (offsets.bpSys ?? 0);
    const targetDia = isShock ? 0 : (next.baselineBpDia ?? 75) + (offsets.bpDia ?? 0);
    if (next.bpSys > 0) {
      next.bpSys = next.bpSys + stochasticRound((targetSys - next.bpSys) * 0.006);
      next.bpSys = clamp(jitter(next.bpSys, 1.5), 0, 260);
    }
    if (next.bpDia > 0) {
      next.bpDia = next.bpDia + stochasticRound((targetDia - next.bpDia) * 0.006);
      next.bpDia = clamp(jitter(next.bpDia, 1.0), 0, 160);
    }
  }

  // --- Inhalation agent uptake / wash-out ---------------------------------
  // MAC values used: sevo 2.0%, iso 1.2%, des 6.0%, N2O 104% (so we use a
  // fractional contribution).  Each volatile contributes additively in MAC
  // units to the depth-of-anaesthesia effect.
  const macSum =
    next.etSevoflurane / 2.0 +
    next.etIsoflurane / 1.2 +
    next.etDesflurane / 6.0 +
    next.etN2O / 104;

  if (macSum > 0.05) {
    // Push BIS toward an awake-vs-deep target driven by total MAC
    const bisTarget = clamp(95 - macSum * 55, 25, 98);
    next.bis = clamp(next.bis + (bisTarget - next.bis) * 0.06, 0, 98);
    // CV depression scales with halogenated load (N2O excluded — minimal CV effect)
    const halogenatedMac =
      next.etSevoflurane / 2.0 + next.etIsoflurane / 1.2 + next.etDesflurane / 6.0;
    if (halogenatedMac > 0.2) {
      next.bpSys = clamp(next.bpSys - halogenatedMac * 0.6, 50, 240);
      next.bpDia = clamp(next.bpDia - halogenatedMac * 0.4, 25, 140);
    }
    // Desflurane ↑HR specifically
    if (next.etDesflurane > 5) next.hr = clamp(next.hr + 0.4, 35, 180);
  }

  // --- BIS drift back toward wake ------------------------------------------
  const hasHypnotic = next.activeEffects.some((e) =>
    ['propofol', 'etomidate', 'midazolam', 'dexmedetomidine'].includes(e.drug.toLowerCase())
  ) || macSum > 0.05;
  if (!hasHypnotic && next.bis > 0 && next.bis < 96) {
    next.bis = clamp(next.bis + 0.4, 0, 98);
  }

  // --- Neuromuscular block dynamics ---------------------------------------
  // Depolarizing (succinylcholine) block: classic pattern is fasciculations →
  // sustained block with NO fade (T4/T1 ratio stays ~1.0 — all four twitches
  // diminish together rather than fading sequentially) → quick spontaneous
  // recovery.  Non-depolarizing (roc/vec/cis) block: fade IS present
  // (T4/T1 < 1.0) and recovery is slower / pharmacologically-reversed.
  const succEffect = next.activeEffects.find((e) => e.drug.toLowerCase() === 'succinylcholine');
  const nondepolEffect = next.activeEffects.find((e) =>
    ['rocuronium', 'vecuronium', 'cisatracurium'].includes(e.drug.toLowerCase())
  );

  if (succEffect) {
    next.nmbType = 'depolarizing';
    const t = elapsedSeconds - succEffect.startTime;
    // Phase: fasciculations 0–25 s, dense block 25 s – ~5 min, recovery thereafter
    if (t < 25) {
      next.tof = 4;          // twitches still present during fasciculations
      next.tofRatio = 1;     // no fade
      next.isParalyzed = false;
    } else if (t < 300) {
      next.tof = 0;
      next.tofRatio = 1;     // KEY: depol block has no fade — ratio stays 1.0
      next.isParalyzed = true;
      next.isApneic = true;
    }
  } else if (nondepolEffect) {
    next.nmbType = 'nondepolarizing';
    next.isParalyzed = true;
    next.isApneic = true;
    // Nondepolarizing: tof + tofRatio drop together; ratio shows fade.
    const t = elapsedSeconds - nondepolEffect.startTime;
    if (t < nondepolEffect.onset) {
      // Onset: ratio drops faster than count
      next.tofRatio = clamp(1 - t / nondepolEffect.onset, 0, 1);
    } else {
      next.tofRatio = 0;
    }
  } else {
    // No active paralytic — recover gradually
    if (next.tof < 4 && elapsedSeconds % 4 === 0) {
      next.tof = clamp(next.tof + 1, 0, 4);
    }
    if (next.tofRatio < 1) {
      next.tofRatio = clamp(next.tofRatio + 0.04, 0, 1);
    }
    if (next.tof >= 3 && next.tofRatio > 0.7) {
      next.isParalyzed = false;
    }
    if (next.tof >= 4 && next.tofRatio >= 0.95) {
      next.nmbType = null;
    }
  }

  // --- Fasciculations clear after ~30 s -----------------------------------
  if (next.fasciculations) {
    if (!succEffect || elapsedSeconds - succEffect.startTime > 30) {
      next.fasciculations = false;
    }
  }

  // --- Laryngospasm dynamics ----------------------------------------------
  // Resolves spontaneously with deepening anesthesia, paralytic, or after a
  // jaw-thrust / positive-pressure manoeuvre is applied (those are airway
  // interventions that flip the flag off).  Otherwise it persists with desat.
  if (next.isLaryngospasm) {
    if (next.isParalyzed) {
      next.isLaryngospasm = false; // succ relaxes the cords
    } else if (next.bis < 50) {
      // Deep enough anesthesia → cords relax over ~20 s
      if (elapsedSeconds % 5 === 0) next.isLaryngospasm = false;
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
  next.tof = Math.round(next.tof);
  next.peakPressure = Math.round(next.peakPressure);
  next.glucose = Math.round(next.glucose);
  next.tofRatio = Math.round(next.tofRatio * 100) / 100; // 2 decimals — clinical
  // Inhalation agents: 1 decimal place (e.g. 1.8% sevo)
  next.etSevoflurane = Math.round(next.etSevoflurane * 10) / 10;
  next.etIsoflurane = Math.round(next.etIsoflurane * 10) / 10;
  next.etDesflurane = Math.round(next.etDesflurane * 10) / 10;
  next.etN2O = Math.round(next.etN2O);
  // --- Advanced Hemodynamics (MAP from CO & SVR) ---------------------------
  // Rule of thumb: MAP ≈ (CO * SVR / 80) + CVP
  // We'll let HR drive CO, and medications drive SVR/SV.
  next.co = (next.hr * next.sv) / 1000;
  // Drugs already act on BP directly (via their deltas), so the hemodynamic target is
  // computed from the drug-free HR/SV/SVR and the drug's BP offset is added on top —
  // otherwise the model would double-count (or cancel) the drug effect.
  const coFree = (Math.max(0, next.hr - (offsets.hr ?? 0)) * Math.max(0, next.sv - (offsets.sv ?? 0))) / 1000;
  const svrFree = next.svr - (offsets.svr ?? 0);
  const mapOffset = (offsets.bpDia ?? 0) + ((offsets.bpSys ?? 0) - (offsets.bpDia ?? 0)) / 3;
  const targetMap = (coFree * svrFree) / 80 + next.cvp + mapOffset;
  
  if (next.status === 'alive' && !next.isArrested && next.hr > 0) {
    // Gradually drift BP towards the value dictated by hemodynamics
    const driftSpeed = 0.05;
    const currentMap = next.map;
    const mapDiff = targetMap - currentMap;
    
    // Adjust sys/dia based on MAP change to maintain pulse pressure
    const pp = next.bpSys - next.bpDia;
    next.bpSys = clamp(next.bpSys + mapDiff * driftSpeed, 0, 260);
    next.bpDia = clamp(next.bpSys - pp, 0, 160);
  }

  // --- Advanced Neurology (CPP & Autoregulation) ---------------------------
  next.cpp = next.map - next.icp;
  
  // Cushing's Triad logic: Rising ICP → sympathetic surge (↑BP), followed by reflex bradycardia
  if (next.icp > 25 && next.status === 'alive') {
    // Hypertension surge
    next.svr = clamp(next.svr + 10, 800, 3000);
    if (next.map > 120) {
      // Reflex bradycardia
      next.hr = clamp(next.hr - 1, 30, 200);
    }
  }

  // --- MAP recalculation ----------------------------------------------------
  next.map = computeMAP(next.bpSys, next.bpDia);

  // Final rounding
  next.svr = Math.round(next.svr);
  next.co = Math.round(next.co * 10) / 10;
  next.cvp = Math.round(next.cvp);
  next.sv = Math.round(next.sv);
  next.icp = Math.round(next.icp);
  next.cpp = Math.round(next.cpp);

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
