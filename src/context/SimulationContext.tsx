import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { PatientState, ActionLog, Scenario, SimSession, ActiveEffect, AlarmLimits, AlarmPriority, ScriptedEvent, ScriptedTriggerEvent } from '../types';
import { tickPatientState, applyMedicationEffect, computeMAP } from '../engine/physiologyEngine';
import { getMedById } from '../data/pharmacology';
import { scaleDrugEffect, ageSensitivity } from '../engine/doseScaling';
import { splitEffect, releaseEffect } from '../engine/effects';

const NONDEPOL_BLOCKERS = ['rocuronium', 'vecuronium', 'cisatracurium'];
import { monitorAudio } from '../engine/monitorAudio';
import { 
  collection, 
  doc, 
  addDoc, 
  setDoc,
} from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { getSocket, getRoomFromUrl, shareableLink } from '../lib/socket';

interface SimContextValue {
  patientState: PatientState;
  actionLogs: ActionLog[];
  session: SimSession | null;
  isRunning: boolean;
  elapsedSeconds: number;
  selectedScenario: Scenario | null;
  nibpCycling: boolean;
  fio2: number;
  /** Pass `groupCase` when running a group case; any other start clears it so
   *  the run isn't recorded as an attempt on the last group case. */
  startSimulation: (scenario: Scenario, groupCase?: { groupId: string; caseId: string } | null) => void;
  stopSimulation: () => void;
  resumeSimulation: () => void;
  resetSimulation: () => void;
  administerMedication: (medId: string, speed: 'fast' | 'slow', dose?: number) => void;
  performAirwayAction: (action: string) => void;
  cycleNIBP: () => void;
  setFio2: (f: number) => void;
  setVentilator: (settings: Partial<Pick<PatientState,
    'ventMode' | 'ventRR' | 'ventTV' | 'ventPinsp' | 'ventPEEP' | 'ventIE'>>) => void;
  setInhalationAgent: (agent: 'sevoflurane' | 'isoflurane' | 'desflurane' | 'n2o', percent: number) => void;
  giveFluid: (label: string, ml: number) => void;
  logAction: (type: ActionLog['actionType'], description: string, details?: Record<string, unknown>) => void;
  updatePatientState: (partial: Partial<PatientState>) => void;
  alarmLimits: AlarmLimits;
  setAlarmLimits: (limits: Partial<AlarmLimits>) => void;
  alarmPriority: AlarmPriority;
  // Multi-user (Socket.IO)
  isHost: boolean;
  peerCount: number;
  roomId: string;
  shareLink: string;
  // Custom scenario group context
  setActiveGroupCase: (groupId: string, caseId: string) => void;
  activeGroupCase: { groupId: string; caseId: string } | null;
  /** Call once the run's attempt is recorded, so it can't be recorded twice. */
  clearActiveGroupCase: () => void;
}

const clampN = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

const defaultState: PatientState = {
  hr: 78,
  bpSys: 122,
  bpDia: 76,
  map: 91,
  spo2: 99,
  etco2: 38,
  rr: 14,
  bis: 97,
  tof: 4,
  tofRatio: 1,
  nmbType: null,
  temp: 37.0,
  glucose: 105,
  peakPressure: 0,
  isApneic: false,
  isIntubated: false,
  isParalyzed: false,
  isMasked: false,
  isArrested: false,
  isBronchospasm: false,
  isLaryngospasm: false,
  isVentilating: false,
  rhythm: 'nsr',
  stSegment: 0,
  fasciculations: false,
  seizures: false,
  sweating: false,
  pupilSize: 3.5,
  cyanosis: 0,
  pallor: 0,
  flushing: 0,
  status: 'alive',
  activeEffects: [],
  airwayInterventions: [],
  preoxygenated: false,
  fio2: 0.21,
  ventMode: 'VC',
  ventRR: 12,
  ventTV: 480,
  ventPinsp: 16,
  ventPEEP: 5,
  ventIE: 2,
  etSevoflurane: 0,
  etIsoflurane: 0,
  etDesflurane: 0,
  etN2O: 0,
  svr: 1200,
  co: 5.0,
  cvp: 5,
  sv: 70,
  icp: 10,
  cpp: 81,
  isAutoregulationBroken: false,
};

function evalOp(left: number, op: string, right: number): boolean {
  switch (op) {
    case '<': return left < right;
    case '<=': return left <= right;
    case '>': return left > right;
    case '>=': return left >= right;
    case '==': return left === right;
    case '!=': return left !== right;
    default: return false;
  }
}

const INHALATION_AGENT_KEY: Record<'sevoflurane' | 'isoflurane' | 'desflurane' | 'n2o',
  'etSevoflurane' | 'etIsoflurane' | 'etDesflurane' | 'etN2O'> = {
  sevoflurane: 'etSevoflurane',
  isoflurane: 'etIsoflurane',
  desflurane: 'etDesflurane',
  n2o: 'etN2O',
};

const INHALATION_AGENT_MAX: Record<'sevoflurane' | 'isoflurane' | 'desflurane' | 'n2o', number> = {
  sevoflurane: 8,
  isoflurane: 5,
  desflurane: 12,
  n2o: 70,
};

const INHALATION_AGENT_LABEL: Record<'sevoflurane' | 'isoflurane' | 'desflurane' | 'n2o', string> = {
  sevoflurane: 'Sevoflurane',
  isoflurane: 'Isoflurane',
  desflurane: 'Desflurane',
  n2o: 'N2O',
};

const SimContext = createContext<SimContextValue | null>(null);

export function SimulationProvider({ children }: { children: React.ReactNode }) {
  const [patientState, setPatientState] = useState<PatientState>(defaultState);
  const [actionLogs, setActionLogs] = useState<ActionLog[]>([]);
  const [session, setSession] = useState<SimSession | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [selectedScenario, setSelectedScenario] = useState<Scenario | null>(null);
  const ageRef = useRef<number | undefined>(undefined);
  ageRef.current = selectedScenario?.patientInfo?.age;
  const [nibpCycling, setNibpCycling] = useState(false);
  const [alarmLimits, setAlarmLimitsState] = useState<AlarmLimits>({
    hrLow: 40,
    hrHigh: 140,
    bpSysLow: 90,
    bpSysHigh: 180,
    spo2Low: 94,
    etco2Low: 25,
    etco2High: 50,
  });
  const [alarmPriority, setAlarmPriority] = useState<AlarmPriority>('none');

  // Refs for tracking scripted events and group case context
  const firedEventsRef = useRef<Set<string>>(new Set());
  const activeGroupCaseRef = useRef<{ groupId: string; caseId: string } | null>(null);
  const [activeGroupCase, setActiveGroupCase] = useState<{ groupId: string; caseId: string } | null>(null);

  const setAlarmLimits = useCallback((limits: Partial<AlarmLimits>) => {
    setAlarmLimitsState(prev => ({ ...prev, ...limits }));
    if (isHostRef.current) {
      try { getSocket().emit('action', { kind: 'setAlarmLimits', limits }); } catch { /* offline */ }
    }
  }, []);

  // ---- Alarm calculation ----------------------------------------------------
  useEffect(() => {
    if (!isRunning) {
      setAlarmPriority('none');
      monitorAudio.setAlarm('none');
      return;
    }

    const { hr, bpSys, spo2, etco2, isArrested, status } = patientState;
    let prio: AlarmPriority = 'none';

    if (status === 'dead' || isArrested || spo2 < 85 || bpSys < 60) {
      prio = 'high';
    } else if (
      hr < alarmLimits.hrLow || hr > alarmLimits.hrHigh ||
      spo2 < alarmLimits.spo2Low ||
      bpSys < alarmLimits.bpSysLow || bpSys > alarmLimits.bpSysHigh ||
      etco2 < alarmLimits.etco2Low || etco2 > alarmLimits.etco2High
    ) {
      prio = 'medium';
    }

    setAlarmPriority(prio);
    monitorAudio.setAlarm(prio);
  }, [patientState, alarmLimits, isRunning]);

  // ---- Pulse Beeper ---------------------------------------------------------
  // The interval is keyed only on HR / lifecycle state — SpO2 is read live from
  // a ref so frequent SpO2 changes don't tear down and rebuild the interval.
  const spo2Ref = useRef(patientState.spo2);
  spo2Ref.current = patientState.spo2;

  useEffect(() => {
    if (!isRunning || patientState.status === 'dead' || patientState.isArrested) return;

    const hr = patientState.hr;
    if (hr <= 0) return;

    const intervalMs = (60 / hr) * 1000;
    const interval = setInterval(() => {
      monitorAudio.playPulse(spo2Ref.current);
    }, intervalMs);

    return () => clearInterval(interval);
  }, [patientState.hr, patientState.status, patientState.isArrested, isRunning]);

  // ---- Multi-user (Socket.IO) state -----------------------------------------
  // The first client in a room becomes the "host" — they run the physiology
  // tick locally and broadcast the resulting patientState. Other clients
  // ("viewers") simply mirror what they receive. Any client can fire actions
  // (give meds, intubate, etc.); viewer actions are forwarded to the host.
  const [isHost, setIsHost] = useState(true);
  const [peerCount, setPeerCount] = useState(1);
  const [roomId] = useState(() => getRoomFromUrl());
  const [shareLink] = useState(() => shareableLink());
  const isHostRef = useRef(true);
  const remoteApplyRef = useRef(false); // suppresses re-broadcast when applying remote state

  const stateRef = useRef(patientState);
  const logsRef = useRef(actionLogs);
  const elapsedRef = useRef(elapsedSeconds);
  const sessionIdRef = useRef<string | null>(null);

  stateRef.current = patientState;
  logsRef.current = actionLogs;
  elapsedRef.current = elapsedSeconds;
  isHostRef.current = isHost;

  const addLog = useCallback(
    async (type: ActionLog['actionType'], description: string, details?: Record<string, unknown>) => {
      const log: ActionLog = {
        id: crypto.randomUUID(),
        elapsedSeconds: elapsedRef.current,
        actionType: type,
        description,
        details,
        timestamp: new Date(),
      };
      setActionLogs((prev) => [log, ...prev]);

      if (sessionIdRef.current) {
        const logPath = `sim_sessions/${sessionIdRef.current}/logs`;
        try {
          await addDoc(collection(db, logPath), {
            elapsed_seconds: log.elapsedSeconds,
            action_type: type,
            description,
            details: details ?? {},
            timestamp: new Date().toISOString()
          });
        } catch (error) {
          console.warn('Logging offline or error:', error);
        }
      }
    },
    []
  );

  const startSimulation = useCallback(async (scenario: Scenario, groupCase?: { groupId: string; caseId: string } | null) => {
    activeGroupCaseRef.current = groupCase ?? null;
    setActiveGroupCase(groupCase ?? null);
    const initialState: PatientState = {
      ...defaultState,
      ...scenario.initialState,
    };
    // Remember the patient's own baseline so vitals drift back to *their* normal.
    initialState.baselineBpSys = initialState.bpSys > 0 ? initialState.bpSys : undefined;
    initialState.baselineBpDia = initialState.bpDia > 0 ? initialState.bpDia : undefined;
    // Keep the hemodynamic model consistent with the starting BP (MAP = CO × SVR / 80 + CVP),
    // otherwise the engine slowly drags BP toward the default SVR's MAP.
    if (scenario.initialState?.svr === undefined && initialState.bpSys > 0 && initialState.co > 0) {
      const map0 = computeMAP(initialState.bpSys, initialState.bpDia);
      initialState.svr = Math.round(clampN(((map0 - initialState.cvp) * 80) / initialState.co, 400, 3000));
    }
    initialState.baselineHr = initialState.hr > 0 && initialState.rhythm === 'nsr' ? initialState.hr : undefined;

    firedEventsRef.current = new Set();
    setPatientState(initialState);
    setActionLogs([]);
    setElapsedSeconds(0);
    setSelectedScenario(scenario);
    setIsRunning(true);

    // Tell every other client in the room which scenario we picked.
    try {
      getSocket().emit('scenario', scenario);
    } catch { /* socket not ready */ }

    try {
      const sessionRef = doc(collection(db, 'sim_sessions'));
      const id = sessionRef.id;
      
      await setDoc(sessionRef, {
        scenario_id: scenario.id,
        scenario_name: scenario.name,
        patient_state: initialState,
        outcome: 'in_progress',
        started_at: new Date().toISOString(),
        user_id: auth.currentUser?.uid || 'guest'
      });

      sessionIdRef.current = id;
      setSession({
        id,
        scenarioId: scenario.id,
        scenarioName: scenario.name,
        startedAt: new Date(),
        elapsedSeconds: 0,
        outcome: 'in_progress',
      });
    } catch (error) {
      console.warn('Simulation start offline or error:', error);
    }

    setTimeout(() => {
      addLog('system', `Scenario started: ${scenario.name}`);
      addLog('system', `Patient: ${scenario.patientInfo.name}, ${scenario.patientInfo.age}yo, ${scenario.patientInfo.weight}kg — ${scenario.patientInfo.procedure}`);
    }, 50);
  }, [addLog]);

  const stopSimulation = useCallback(() => {
    setIsRunning(false);
    addLog('system', 'Simulation paused');
  }, [addLog]);

  const resumeSimulation = useCallback(() => {
    setIsRunning(true);
    addLog('system', 'Simulation resumed');
  }, [addLog]);

  const resetSimulation = useCallback(() => {
    firedEventsRef.current = new Set();
    activeGroupCaseRef.current = null;
    setActiveGroupCase(null);
    setIsRunning(false);
    setPatientState(defaultState);
    setActionLogs([]);
    setElapsedSeconds(0);
    setSession(null);
    setSelectedScenario(null);
    sessionIdRef.current = null;
    // Tell the room the case is over so viewers don't keep the old scenario.
    if (isHostRef.current) {
      try { getSocket().emit('reset'); } catch { /* socket not ready */ }
    }
  }, []);

  const administerMedication = useCallback(
    (medId: string, speed: 'fast' | 'slow', dose?: number) => {
      // If we're a viewer, forward the action to the host via Socket.IO.
      if (!isHostRef.current) {
        try {
          getSocket().emit('action', { kind: 'administerMedication', medId, speed, dose });
        } catch { /* offline */ }
        return;
      }

      const med = getMedById(medId);
      if (!med) return;

      const currentState = stateRef.current;
      const doseVal = dose ?? 1;
      const sensitivity = ageSensitivity(ageRef.current, med.category);
      const effects = scaleDrugEffect(
        currentState,
        med.effects(currentState, speed, doseVal),
        doseVal,
        sensitivity,
      );

      // During arrest the vitals are zeros, so "change from now" is meaningless —
      // apply those effects as absolute targets (legacy path). Otherwise track numeric
      // changes as deltas so doses stack and wear off.
      const trackDeltas = !currentState.isArrested && currentState.hr > 0;
      const buildEffect = (id: string, label: string, target: Partial<PatientState>, onset: number, duration: number, magnitude: number): ActiveEffect => {
        const base = { id: crypto.randomUUID(), drug: id, effect: label, startTime: elapsedRef.current, onset, duration, magnitude };
        if (!trackDeltas) return { ...base, targetState: target };
        const { delta, flags } = splitEffect(currentState, target);
        // A reversal's twitch recovery is permanent — it comes from releasing the
        // blocker below, not from a time-limited delta that would re-paralyse later.
        if (med.category === 'reversal') delete delta.tof;
        return { ...base, targetState: flags, delta, applied: {} };
      };

      const tracked = buildEffect(med.id, med.name, effects, med.onset, med.duration, speed === 'fast' ? 1 : 0.6);
      const newEffects: ActiveEffect[] = [tracked];

      // Optional transient burst — used for things like RSI hypotension that
      // last ~60 s and then wash out, layered on top of the sustained effect.
      const transient = med.transientEffects?.(currentState, speed, doseVal);
      if (transient && doseVal > 0) {
        newEffects.push(buildEffect(
          `${med.id}_transient`,
          `${med.name} (transient)`,
          scaleDrugEffect(currentState, transient.state, doseVal, sensitivity),
          transient.onset ?? 5,
          transient.duration,
          1,
        ));
      }

      // Antagonists end the action of the drug they reverse: sugammadex always
      // (for roc/vec), neostigmine only once some twitches have returned (TOF >= 2).
      const reverses = med.id === 'sugammadex' || (med.id === 'neostigmine' && currentState.tof >= 2);
      const nowT = elapsedRef.current;

      setPatientState((prev) => ({
        ...prev,
        activeEffects: [
          ...(reverses
            ? prev.activeEffects.map((e) =>
                NONDEPOL_BLOCKERS.includes(e.drug) ? releaseEffect(e, nowT) : e)
            : prev.activeEffects),
          ...newEffects,
        ],
      }));
      addLog(
        'medication',
        `${med.name} ${doseVal !== 1 ? `${doseVal}× dose ` : ''}— ${speed === 'fast' ? 'RAPID push' : 'slow push'}`,
        { medId, speed, dose }
      );
    },
    [addLog]
  );

  const performAirwayAction = useCallback(
    (action: string) => {
      if (!isHostRef.current) {
        try { getSocket().emit('action', { kind: 'performAirwayAction', action }); } catch { /* offline */ }
        return;
      }
      const currentState = stateRef.current;
      let patch: Partial<PatientState> = {};
      let onset = 0; // Onset in seconds (0 = immediate, 3 = 3 seconds)

      switch (action) {
        case 'preoxygenate':
          patch = { preoxygenated: true, fio2: 1.0, spo2: Math.min(100, currentState.spo2 + 3) };
          onset = 2;
          break;
        case 'mask_ventilate':
          patch = { isMasked: true, isApneic: false, fio2: Math.max(currentState.fio2, 1.0) };
          onset = 1;
          break;
        case 'intubate':
          // Intubation without adequate paralysis (or deep enough plane) →
          // laryngospasm: the cords clamp shut, no gas exchange, peak airway
          // pressure spikes, SpO2 falls.  No ETT placed.
          if (!currentState.isParalyzed && currentState.bis > 60) {
            addLog('airway', '⚠ Laryngospasm! Intubation attempted without paralysis / light plane');
            patch = {
              isLaryngospasm: true,
              isApneic: true,
              isMasked: false,
              peakPressure: Math.max(currentState.peakPressure, 38),
              spo2: Math.max(currentState.spo2 - 8, 0),
              hr: Math.min(currentState.hr + 25, 180),
            };
            onset = 1;
            break;
          }
          patch = {
            isIntubated: true,
            isMasked: false,
            isApneic: false,
            isVentilating: true,
            isLaryngospasm: false,
            fio2: Math.max(currentState.fio2, 1.0),
          };
          onset = 3;
          break;
        case 'extubate':
          // Extubation safety check: paralyzed, deeply anesthetized, or apneic
          // patients should NOT be extubated.  Doing so causes immediate
          // hypoxia + airway loss + likely laryngospasm.
          if (
            currentState.isParalyzed ||
            currentState.tof < 3 ||
            currentState.bis < 70 ||
            currentState.spo2 < 92
          ) {
            addLog('airway', '⚠ Premature extubation — patient not meeting extubation criteria');
            patch = {
              isIntubated: false,
              isApneic: true,
              isVentilating: false,
              isLaryngospasm: !currentState.isParalyzed, // paralysed cords don't spasm
              fio2: 0.21,
              spo2: Math.max(currentState.spo2 - 4, 0),
            };
            onset = 1;
            break;
          }
          patch = {
            isIntubated: false,
            isApneic: false,
            isVentilating: false,
            isLaryngospasm: false,
            fio2: 0.21,
          };
          onset = 1;
          break;
        case 'remove_mask':
          patch = { isMasked: false, fio2: 0.21 };
          onset = 0;
          break;
        case 'surgical_airway':
          patch = { isIntubated: true, isMasked: false, isApneic: false, isVentilating: true, fio2: 1.0 };
          addLog('airway', 'Surgical airway / Cricothyrotomy performed');
          onset = 4;
          break;
        case 'needle_decompression':
          patch = {
            bpSys: Math.min(currentState.bpSys + 40, 120),
            bpDia: Math.min(currentState.bpDia + 20, 80),
            spo2: Math.min(currentState.spo2 + 10, 99),
            peakPressure: Math.max(15, currentState.peakPressure - 20),
          };
          onset = 2;
          break;
        case 'chest_tube':
          patch = {
            bpSys: Math.min(currentState.bpSys + 30, 120),
            spo2: Math.min(currentState.spo2 + 8, 99),
            peakPressure: Math.max(15, currentState.peakPressure - 15),
          };
          onset = 3;
          break;
        case 'jaw_thrust':
          // Larson manoeuvre: firm bilateral pressure at mandibular angle —
          // clears partial laryngospasm and supports a patent upper airway.
          patch = { isApneic: false, isLaryngospasm: false };
          onset = 1;
          break;
        case 'cpr':
          // CPR yields ~25–30% of normal CO. Cap perfusion-derived SpO2 at 70
          // only if patient was already hypoxic; never *lower* an already-OK SpO2.
          patch = {
            spo2: Math.max(currentState.spo2, Math.min(currentState.spo2 + 5, 70)),
            etco2: 18,
            bpSys: 60,
            bpDia: 30,
          };
          onset = 2;
          break;
        case 'defibrillate':
          if (currentState.rhythm === 'vfib' || currentState.rhythm === 'vt') {
            patch = {
              rhythm: 'nsr',
              isArrested: false,
              hr: 62,
              bpSys: 85,
              bpDia: 52,
            };
          } else {
            addLog('airway', 'Shock delivered but rhythm not shockable');
          }
          onset = 1;
          break;
        case 'cardiovert':
          if (currentState.rhythm === 'svt' || currentState.rhythm === 'afib') {
            patch = { rhythm: 'nsr', hr: 82 };
          }
          onset = 1;
          break;
        case 'pace':
          patch = { rhythm: 'paced', hr: 72, isArrested: false };
          onset = 1;
          break;
        case 'start_vent':
          if (currentState.isIntubated) {
            patch = { isVentilating: true, isApneic: false };
          }
          onset = 1;
          break;
        case 'stop_vent':
          patch = { isVentilating: false };
          onset = 0;
          break;
        default:
          break;
      }

      if (Object.keys(patch).length > 0) {
        const intervention = {
          id: crypto.randomUUID(),
          type: action,
          startTime: elapsedRef.current,
          onset: onset || 1,
          targetState: patch,
        };
        setPatientState((prev) => ({
          ...prev,
          airwayInterventions: [...prev.airwayInterventions, intervention],
        }));
      }

      const labels: Record<string, string> = {
        preoxygenate: 'Pre-oxygenation via NRB (FiO2 1.0)',
        mask_ventilate: 'Bag-Mask Ventilation initiated',
        intubate: 'Endotracheal intubation — ETT secured, cuff up',
        extubate: 'Extubation performed',
        remove_mask: 'Mask removed',
        surgical_airway: 'Surgical airway (cricothyrotomy)',
        needle_decompression: 'Needle decompression — 14g, 2nd ICS MCL',
        chest_tube: 'Chest tube placed — 5th ICS MAL',
        jaw_thrust: 'Jaw-thrust / Larson manoeuvre',
        cpr: 'CPR initiated — 100–120 compressions/min',
        defibrillate: 'Defibrillation 200J biphasic delivered',
        cardiovert: 'Synchronized cardioversion 100J',
        pace: 'Transcutaneous pacing started @ 72 bpm',
        start_vent: 'Mechanical ventilation started (VC, TV 8 mL/kg)',
        stop_vent: 'Mechanical ventilation stopped',
      };

      if (labels[action]) addLog('airway', labels[action]);
    },
    [addLog]
  );

  const cycleNIBP = useCallback(() => {
    if (nibpCycling) return;
    setNibpCycling(true);
    addLog('monitoring', 'NIBP cycling...');
    setTimeout(() => {
      setNibpCycling(false);
      addLog(
        'vitals',
        `NIBP: ${stateRef.current.bpSys}/${stateRef.current.bpDia} (MAP ${stateRef.current.map})`
      );
    }, 8000);
  }, [nibpCycling, addLog]);

  const setFio2 = useCallback((f: number) => {
    if (!isHostRef.current) {
      try { getSocket().emit('action', { kind: 'setFio2', f }); } catch { /* offline */ }
      return;
    }
    setPatientState((prev) => ({ ...prev, fio2: Math.max(0.21, Math.min(1, f)) }));
    addLog('ventilator', `FiO2 set to ${Math.round(f * 100)}%`);
  }, [addLog]);

  const setVentilator = useCallback(
    (settings: Partial<Pick<PatientState,
      'ventMode' | 'ventRR' | 'ventTV' | 'ventPinsp' | 'ventPEEP' | 'ventIE'>>) => {
      if (!isHostRef.current) {
        try { getSocket().emit('action', { kind: 'setVentilator', settings }); } catch { /* offline */ }
        return;
      }
      setPatientState((prev) => ({ ...prev, ...settings }));
      const parts: string[] = [];
      if (settings.ventMode) parts.push(`Mode ${settings.ventMode}`);
      if (settings.ventRR != null) parts.push(`RR ${settings.ventRR}`);
      if (settings.ventTV != null) parts.push(`TV ${settings.ventTV}mL`);
      if (settings.ventPinsp != null) parts.push(`Pinsp ${settings.ventPinsp}cmH2O`);
      if (settings.ventPEEP != null) parts.push(`PEEP ${settings.ventPEEP}`);
      if (settings.ventIE != null) parts.push(`I:E 1:${settings.ventIE}`);
      if (parts.length) addLog('ventilator', `Vent ${parts.join(' · ')}`);
    },
    [addLog]
  );

  const setInhalationAgent = useCallback(
    (agent: 'sevoflurane' | 'isoflurane' | 'desflurane' | 'n2o', percent: number) => {
      if (!isHostRef.current) {
        try { getSocket().emit('action', { kind: 'setInhalationAgent', agent, percent }); } catch { /* offline */ }
        return;
      }
      const key = INHALATION_AGENT_KEY[agent];
      const max = INHALATION_AGENT_MAX[agent];
      const clamped = Math.max(0, Math.min(max, percent));
      setPatientState((prev) => ({ ...prev, [key]: clamped }));
      addLog('ventilator', `${INHALATION_AGENT_LABEL[agent]} dialed to ${clamped}%`);
    },
    [addLog]
  );

  const giveFluid = useCallback((label: string, ml: number) => {
    if (!isHostRef.current) {
      try { getSocket().emit('action', { kind: 'giveFluid', label, ml }); } catch { /* offline */ }
      return;
    }
    setPatientState((prev) => ({
      ...prev,
      bpSys: Math.min(prev.bpSys + Math.round(ml / 50), 180),
      bpDia: Math.min(prev.bpDia + Math.round(ml / 80), 105),
    }));
    addLog('fluid', `${label} ${ml} mL infused`);
  }, [addLog]);

  const updatePatientState = useCallback((partial: Partial<PatientState>) => {
    setPatientState((prev) => applyMedicationEffect(prev, partial));
  }, []);

  const clearActiveGroupCase = useCallback(() => {
    activeGroupCaseRef.current = null;
    setActiveGroupCase(null);
  }, []);

  const setActiveGroupCaseCallback = useCallback((groupId: string, caseId: string) => {
    activeGroupCaseRef.current = { groupId, caseId };
    setActiveGroupCase({ groupId, caseId });
  }, []);

  // Main simulation tick — only the HOST runs this. Viewers receive
  // patientState updates over Socket.IO and mirror them.
  useEffect(() => {
    if (!isRunning) return;
    if (!isHost) return;

    const interval = setInterval(() => {
      setElapsedSeconds((prev) => {
        const next = prev + 1;
        elapsedRef.current = next;

        if (selectedScenario?.triggerDelay && next === selectedScenario.triggerDelay) {
          setPatientState((s) => {
            if (selectedScenario.triggerEvent) {
              return applyMedicationEffect(s, selectedScenario.triggerEvent(s));
            }
            return s;
          });
          addLog('system', `Crisis trigger: ${selectedScenario.name}`);
        }

        // Handle scripted events (medication, airway, timed state changes)
        const scripted: ScriptedEvent[] = selectedScenario?.scriptedEvents ?? [];
        for (const evt of scripted) {
          if (evt.type === 'trigger') continue; // triggers handled in separate useEffect
          if (firedEventsRef.current.has(evt.id)) continue;
          if (next >= evt.atSeconds) {
            firedEventsRef.current.add(evt.id);
            if (evt.type === 'medication') {
              const medEvt = evt as any;
              administerMedication(medEvt.medId, medEvt.speed, medEvt.dose);
            } else if (evt.type === 'airway') {
              const airEvt = evt as any;
              performAirwayAction(airEvt.action);
            } else if (evt.type === 'timed_state_change') {
              const stateEvt = evt as any;
              setPatientState((prev) => applyMedicationEffect(prev, stateEvt.statePatch));
              addLog('system', stateEvt.label ?? 'Scripted state change');
            }
          }
        }

        return next;
      });

      setPatientState((prev) => tickPatientState(prev, elapsedRef.current));
    }, 1000);

    return () => clearInterval(interval);
  }, [isRunning, isHost, selectedScenario, addLog, administerMedication, performAirwayAction]);

  // Trigger evaluation — check condition-based scripted events
  useEffect(() => {
    if (!isRunning || !isHost) return;
    const scripted: ScriptedEvent[] = selectedScenario?.scriptedEvents ?? [];
    for (const evt of scripted.filter(e => e.type === 'trigger')) {
      const te = evt as ScriptedTriggerEvent;
      if (te.oneShot && firedEventsRef.current.has(te.id)) continue;
      if (elapsedRef.current < (te.atSeconds ?? 0)) continue; // not armed yet
      const rawVal = (patientState as unknown as Record<string, unknown>)[te.conditionVital];
      const val = typeof rawVal === 'boolean' ? (rawVal ? 1 : 0) : Number(rawVal);
      const cmp = typeof te.conditionValue === 'boolean' ? (te.conditionValue ? 1 : 0) : Number(te.conditionValue);
      const met = Number.isFinite(val) && evalOp(val, te.conditionOperator, cmp);
      if (met) {
        setPatientState(s => applyMedicationEffect(s, te.statePatch));
        addLog('system', te.label?.trim() || `Trigger: ${te.conditionVital} ${te.conditionOperator} ${te.conditionValue}`);
        if (te.oneShot) firedEventsRef.current.add(te.id);
      }
    }
  }, [patientState, isRunning, isHost, selectedScenario, addLog]);

  // ---- Socket.IO wiring ----------------------------------------------------
  // Connect once. Receive snapshot/state/action/scenario events. Broadcast
  // local state ticks if we're the host.
  useEffect(() => {
    const socket = getSocket();

    const onSnapshot = (snap: {
      patientState?: PatientState;
      scenario?: Scenario | null;
      elapsedSeconds?: number;
      isRunning?: boolean;
      isHostTaken?: boolean;
    }) => {
      // If the room already has a running sim, we are NOT the host.
      if (snap?.isRunning || snap?.isHostTaken) {
        setIsHost(false);
      }
      if (snap?.patientState) {
        remoteApplyRef.current = true;
        setPatientState(snap.patientState);
      }
      if (snap?.scenario) setSelectedScenario(snap.scenario);
      if (typeof snap?.elapsedSeconds === 'number') {
        setElapsedSeconds(snap.elapsedSeconds);
        elapsedRef.current = snap.elapsedSeconds;
      }
      if (typeof snap?.isRunning === 'boolean') setIsRunning(snap.isRunning);
    };

    const onState = (payload: {
      patientState?: PatientState;
      elapsedSeconds?: number;
      isRunning?: boolean;
    }) => {
      if (isHostRef.current) return; // host ignores remote state
      if (payload.patientState) {
        remoteApplyRef.current = true;
        setPatientState(payload.patientState);
      }
      if (typeof payload.elapsedSeconds === 'number') {
        setElapsedSeconds(payload.elapsedSeconds);
        elapsedRef.current = payload.elapsedSeconds;
      }
      if (typeof payload.isRunning === 'boolean') setIsRunning(payload.isRunning);
    };

    const onScenario = (scenario: Scenario | null) => {
      if (isHostRef.current) return; // host already has it
      setSelectedScenario(scenario);
    };

    const onReset = () => {
      if (isHostRef.current) return;
      setIsRunning(false);
      setActionLogs([]);
      setElapsedSeconds(0);
      setSelectedScenario(null);
    };

    const onPresence = (p: { count: number }) => {
      setPeerCount(p.count);
    };

    socket.on('snapshot', onSnapshot);
    socket.on('state', onState);
    socket.on('scenario', onScenario);
    socket.on('reset', onReset);
    socket.on('presence', onPresence);

    return () => {
      socket.off('snapshot', onSnapshot);
      socket.off('state', onState);
      socket.off('scenario', onScenario);
      socket.off('reset', onReset);
      socket.off('presence', onPresence);
    };
  }, []);

  // Host: broadcast state on every change (skip when we just received a remote update).
  useEffect(() => {
    if (!isHost) return;
    if (remoteApplyRef.current) {
      remoteApplyRef.current = false;
      return;
    }
    const socket = getSocket();
    socket.emit('state', {
      patientState,
      elapsedSeconds,
      isRunning,
    });
  }, [patientState, elapsedSeconds, isRunning, isHost]);

  // Host: receive forwarded actions from viewers and apply them locally.
  useEffect(() => {
    if (!isHost) return;
    const socket = getSocket();

    const onAction = (payload: { kind: string; by?: string;
      medId?: string; speed?: 'fast' | 'slow'; dose?: number;
      action?: string; f?: number; label?: string; ml?: number;
      settings?: Partial<Pick<PatientState,
        'ventMode' | 'ventRR' | 'ventTV' | 'ventPinsp' | 'ventPEEP' | 'ventIE'>>;
      agent?: 'sevoflurane' | 'isoflurane' | 'desflurane' | 'n2o';
      percent?: number;
      limits?: Partial<AlarmLimits>; }) => {
      switch (payload.kind) {
        case 'administerMedication':
          if (payload.medId && payload.speed) administerMedication(payload.medId, payload.speed, payload.dose);
          break;
        case 'performAirwayAction':
          if (payload.action) performAirwayAction(payload.action);
          break;
        case 'setFio2':
          if (typeof payload.f === 'number') setFio2(payload.f);
          break;
        case 'setVentilator':
          if (payload.settings) setVentilator(payload.settings);
          break;
        case 'setInhalationAgent':
          if (payload.agent && typeof payload.percent === 'number') setInhalationAgent(payload.agent, payload.percent);
          break;
        case 'giveFluid':
          if (payload.label && typeof payload.ml === 'number') giveFluid(payload.label, payload.ml);
          break;
        case 'setAlarmLimits':
          if (payload.limits) setAlarmLimits(payload.limits);
          break;
      }
    };

    socket.on('action', onAction);
    return () => { socket.off('action', onAction); };
  }, [isHost, administerMedication, performAirwayAction, setFio2, setVentilator, setInhalationAgent, giveFluid, setAlarmLimits]);

  return (
    <SimContext.Provider
      value={{
        patientState,
        actionLogs,
        session,
        isRunning,
        elapsedSeconds,
        selectedScenario,
        nibpCycling,
        fio2: patientState.fio2,
        startSimulation,
        stopSimulation,
        resumeSimulation,
        resetSimulation,
        administerMedication,
        performAirwayAction,
        cycleNIBP,
        setFio2,
        setVentilator,
        setInhalationAgent,
        giveFluid,
        logAction: addLog,
        updatePatientState,
        alarmLimits,
        setAlarmLimits,
        alarmPriority,
        isHost,
        peerCount,
        roomId,
        shareLink,
        setActiveGroupCase: setActiveGroupCaseCallback,
        activeGroupCase,
        clearActiveGroupCase,
      }}
    >
      {children}
    </SimContext.Provider>
  );
}

export function useSim(): SimContextValue {
  const ctx = useContext(SimContext);
  if (!ctx) throw new Error('useSim must be used inside SimulationProvider');
  return ctx;
}
