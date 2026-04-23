import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { PatientState, ActionLog, Scenario, SimSession } from '../types';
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
  startSimulation: (scenario: Scenario) => void;
  stopSimulation: () => void;
  resetSimulation: () => void;
  administerMedication: (medId: string, speed: 'fast' | 'slow', dose?: number) => void;
  performAirwayAction: (action: string) => void;
  cycleNIBP: () => void;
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
  isApneic: false,
  isIntubated: false,
  isParalyzed: false,
  isMasked: false,
  isArrested: false,
  rhythm: 'nsr',
  stSegment: 0,
  fasciculations: false,
  seizures: false,
  cyanosis: 0,
  status: 'alive',
  activeEffects: [],
  preoxygenated: false,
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
        await supabase.from('sim_action_logs').insert({
          session_id: sessionIdRef.current,
          elapsed_seconds: log.elapsedSeconds,
          action_type: type,
          description,
          details: details ?? {},
        });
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

    setTimeout(() => {
      addLog('system', `Scenario started: ${scenario.name}`);
      addLog('system', `Patient: ${scenario.patientInfo.name}, ${scenario.patientInfo.age}yo, ${scenario.patientInfo.weight}kg — ${scenario.patientInfo.procedure}`);
    }, 50);
  }, [addLog]);

  const stopSimulation = useCallback(() => {
    setIsRunning(false);
    addLog('system', 'Simulation paused');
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
      const newState = applyMedicationEffect(currentState, effects);

      setPatientState(newState);
      addLog(
        'medication',
        `${med.name} administered (${speed} push)${dose ? ` — ${dose}${med.doseLabel.includes('mcg') ? 'mcg' : 'mg'}` : ''}`,
        { medId, speed, dose }
      );
    },
    [addLog]
  );

  const performAirwayAction = useCallback(
    (action: string) => {
      const currentState = stateRef.current;
      let patch: Partial<PatientState> = {};

      switch (action) {
        case 'preoxygenate':
          patch = { preoxygenated: true, spo2: Math.min(100, currentState.spo2 + 3) };
          break;
        case 'mask_ventilate':
          patch = { isMasked: true, isApneic: false, spo2: Math.min(100, currentState.spo2 + 5) };
          break;
        case 'intubate':
          if (!currentState.isParalyzed && currentState.tof > 0) {
            addLog('airway', 'Intubation attempted — patient not paralyzed (may cause laryngospasm)');
          }
          patch = { isIntubated: true, isMasked: false, isApneic: false, etco2: 38 };
          break;
        case 'extubate':
          patch = { isIntubated: false, isApneic: false };
          break;
        case 'remove_mask':
          patch = { isMasked: false };
          break;
        case 'surgical_airway':
          patch = { isIntubated: true, isMasked: false, isApneic: false, etco2: 38 };
          addLog('airway', 'Surgical airway / Cricothyrotomy performed');
          break;
        case 'needle_decompression':
          patch = {
            bpSys: Math.min(currentState.bpSys + 40, 120),
            bpDia: Math.min(currentState.bpDia + 20, 80),
            spo2: Math.min(currentState.spo2 + 10, 99),
          };
          break;
        case 'cpr':
          patch = { spo2: Math.min(currentState.spo2 + 5, 75), etco2: 15 };
          break;
        case 'defibrillate':
          if (currentState.rhythm === 'vfib' || currentState.rhythm === 'vt') {
            patch = {
              rhythm: 'nsr',
              isArrested: false,
              hr: 60,
              bpSys: 80,
              bpDia: 50,
            };
          }
          break;
        case 'cardiovert':
          if (currentState.rhythm === 'svt') {
            patch = { rhythm: 'nsr', hr: 80 };
          }
          break;
        default:
          break;
      }

      if (Object.keys(patch).length > 0) {
        setPatientState((prev) => applyMedicationEffect(prev, patch));
      }

      const labels: Record<string, string> = {
        preoxygenate: 'Pre-oxygenation via NRB mask (100% O2)',
        mask_ventilate: 'Bag-Mask Ventilation initiated',
        intubate: 'Endotracheal intubation performed — ETT secured',
        extubate: 'Extubation performed',
        remove_mask: 'Mask removed',
        surgical_airway: 'Surgical airway secured (cricothyrotomy)',
        needle_decompression: 'Needle decompression — 14g catheter 2nd ICS MCL',
        cpr: 'CPR initiated — 100 compressions/min',
        defibrillate: 'Defibrillation 200J delivered',
        cardiovert: 'Synchronized cardioversion 100J delivered',
      };

      addLog('airway', labels[action] ?? action);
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
    }, 15000);
  }, [nibpCycling, addLog]);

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

        // Check scenario trigger
        if (selectedScenario?.triggerDelay && next === selectedScenario.triggerDelay) {
          setPatientState((s) => {
            if (selectedScenario.triggerEvent) {
              return { ...s, ...selectedScenario.triggerEvent(s) };
            }
            return s;
          });
          addLog('system', `Crisis event triggered: ${selectedScenario.name}`);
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
        startSimulation,
        stopSimulation,
        resetSimulation,
        administerMedication,
        performAirwayAction,
        cycleNIBP,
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
