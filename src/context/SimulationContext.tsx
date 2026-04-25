import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { PatientState, ActionLog, Scenario, SimSession, ActiveEffect } from '../types';
import { tickPatientState, applyMedicationEffect } from '../engine/physiologyEngine';
import { getMedById } from '../data/pharmacology';
import { supabase } from '../lib/supabase';

interface SimContextValue {
  patientState: PatientState;
  actionLogs: ActionLog[];
  session: SimSession | null;
  isRunning: boolean;
  elapsedSeconds: number;
  selectedScenario: Scenario | null;
  nibpCycling: boolean;
  fio2: number;
  startSimulation: (scenario: Scenario) => void;
  stopSimulation: () => void;
  resumeSimulation: () => void;
  resetSimulation: () => void;
  administerMedication: (medId: string, speed: 'fast' | 'slow', dose?: number) => void;
  performAirwayAction: (action: string) => void;
  cycleNIBP: () => void;
  setFio2: (f: number) => void;
  giveFluid: (label: string, ml: number) => void;
  logAction: (type: ActionLog['actionType'], description: string, details?: Record<string, unknown>) => void;
  updatePatientState: (partial: Partial<PatientState>) => void;
}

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
  temp: 37.0,
  glucose: 105,
  peakPressure: 0,
  isApneic: false,
  isIntubated: false,
  isParalyzed: false,
  isMasked: false,
  isArrested: false,
  isBronchospasm: false,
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
};

const SimContext = createContext<SimContextValue | null>(null);

export function SimulationProvider({ children }: { children: React.ReactNode }) {
  const [patientState, setPatientState] = useState<PatientState>(defaultState);
  const [actionLogs, setActionLogs] = useState<ActionLog[]>([]);
  const [session, setSession] = useState<SimSession | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [selectedScenario, setSelectedScenario] = useState<Scenario | null>(null);
  const [nibpCycling, setNibpCycling] = useState(false);

  const stateRef = useRef(patientState);
  const logsRef = useRef(actionLogs);
  const elapsedRef = useRef(elapsedSeconds);
  const sessionIdRef = useRef<string | null>(null);

  stateRef.current = patientState;
  logsRef.current = actionLogs;
  elapsedRef.current = elapsedSeconds;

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
        try {
          await supabase.from('sim_action_logs').insert({
            session_id: sessionIdRef.current,
            elapsed_seconds: log.elapsedSeconds,
            action_type: type,
            description,
            details: details ?? {},
          });
        } catch {
          // offline / unconfigured supabase — ignore
        }
      }
    },
    []
  );

  const startSimulation = useCallback(async (scenario: Scenario) => {
    const initialState: PatientState = {
      ...defaultState,
      ...scenario.initialState,
    };

    setPatientState(initialState);
    setActionLogs([]);
    setElapsedSeconds(0);
    setSelectedScenario(scenario);
    setIsRunning(true);

    try {
      const { data } = await supabase
        .from('sim_sessions')
        .insert({
          scenario_id: scenario.id,
          scenario_name: scenario.name,
          patient_state: initialState,
          outcome: 'in_progress',
        })
        .select()
        .maybeSingle();

      if (data) {
        sessionIdRef.current = data.id;
        setSession({
          id: data.id,
          scenarioId: scenario.id,
          scenarioName: scenario.name,
          startedAt: new Date(data.started_at),
          elapsedSeconds: 0,
          outcome: 'in_progress',
        });
      }
    } catch {
      // offline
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
    setIsRunning(false);
    setPatientState(defaultState);
    setActionLogs([]);
    setElapsedSeconds(0);
    setSession(null);
    setSelectedScenario(null);
    sessionIdRef.current = null;
  }, []);

  const administerMedication = useCallback(
    (medId: string, speed: 'fast' | 'slow', dose?: number) => {
      const med = getMedById(medId);
      if (!med) return;

      const currentState = stateRef.current;
      const doseVal = dose ?? 1;
      const effects = med.effects(currentState, speed, doseVal);

      // Register a tracked active effect with onset timing
      const tracked: ActiveEffect = {
        id: crypto.randomUUID(),
        drug: med.id,
        effect: med.name,
        startTime: elapsedRef.current,
        onset: med.onset,
        duration: med.duration,
        magnitude: speed === 'fast' ? 1 : 0.6,
        targetState: effects,
      };

      setPatientState((prev) => ({
        ...prev,
        activeEffects: [...prev.activeEffects, tracked],
      }));
      addLog(
        'medication',
        `${med.name} — ${speed === 'fast' ? 'RAPID push' : 'slow push'}`,
        { medId, speed, dose }
      );
    },
    [addLog]
  );

  const performAirwayAction = useCallback(
    (action: string) => {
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
          if (!currentState.isParalyzed && currentState.tof > 1) {
            addLog('airway', 'Intubation — patient not paralyzed; risk of laryngospasm');
          }
          patch = { isIntubated: true, isMasked: false, isApneic: false, isVentilating: true, fio2: Math.max(currentState.fio2, 1.0) };
          onset = 3;
          break;
        case 'extubate':
          patch = { isIntubated: false, isApneic: false, isVentilating: false, fio2: 0.21 };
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
          patch = { isApneic: false };
          onset = 1;
          break;
        case 'cpr':
          patch = { spo2: Math.min(currentState.spo2 + 5, 70), etco2: 18, bpSys: 60, bpDia: 30 };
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
    setPatientState((prev) => ({ ...prev, fio2: Math.max(0.21, Math.min(1, f)) }));
    addLog('ventilator', `FiO2 set to ${Math.round(f * 100)}%`);
  }, [addLog]);

  const giveFluid = useCallback((label: string, ml: number) => {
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

  // Main simulation tick
  useEffect(() => {
    if (!isRunning) return;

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
        return next;
      });

      setPatientState((prev) => tickPatientState(prev, elapsedRef.current));
    }, 1000);

    return () => clearInterval(interval);
  }, [isRunning, selectedScenario, addLog]);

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
        giveFluid,
        logAction: addLog,
        updatePatientState,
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
