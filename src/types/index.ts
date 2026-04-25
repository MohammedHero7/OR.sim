export interface PatientState {
  hr: number;
  bpSys: number;
  bpDia: number;
  map: number;
  spo2: number;
  etco2: number;
  rr: number;
  bis: number;
  tof: number; // 0-4
  temp: number; // Celsius
  glucose: number; // mg/dL
  peakPressure: number; // cm H2O (ventilator peak inspiratory pressure)
  isApneic: boolean;
  isIntubated: boolean;
  isParalyzed: boolean;
  isMasked: boolean;
  isArrested: boolean;
  isBronchospasm: boolean;
  isVentilating: boolean; // mechanical ventilator active
  rhythm: RhythmType;
  stSegment: number; // deviation in mm
  fasciculations: boolean;
  seizures: boolean;
  sweating: boolean;
  pupilSize: number; // mm; 2 = pinpoint (opioid), 4 = normal, 7 = dilated (arrest/sympathetic)
  cyanosis: number; // 0-1
  pallor: number; // 0-1 (shock/anemia)
  flushing: number; // 0-1 (anaphylaxis/histamine)
  status: 'alive' | 'dead';
  activeEffects: ActiveEffect[];
  airwayInterventions: AirwayIntervention[];
  airwayInterventions: AirwayIntervention[];
  preoxygenated: boolean;
  fio2: number; // 0.21 - 1.0
}

export type RhythmType =
  | 'nsr'
  | 'bradycardia'
  | 'tachycardia'
  | 'vfib'
  | 'asystole'
  | 'svt'
  | 'vt'
  | 'peaked_t'
  | 'st_elevation'
  | 'afib'
  | 'pea'
  | 'paced';

export interface ActiveEffect {
  id: string;
  drug: string;
  effect: string;
  onset: number; // seconds to reach full effect
  startTime: number; // elapsed seconds
  onset: number; // seconds to reach full effect
  targetState: Partial<PatientState>; // final state changes to apply
  duration: number; // seconds
  magnitude: number; // 0-1
  targetState: Partial<PatientState>; // final state changes to apply
}

export interface Medication {
  id: string;
  name: string;
  category: MedCategory;
  doseLabel: string;
  onset: number; // seconds
  duration: number; // seconds
  color: string;
  description: string;
  effects: (state: PatientState, speed: 'fast' | 'slow', dose: number) => Partial<PatientState>;
  sideEffects?: (state: PatientState, speed: 'fast' | 'slow') => Partial<PatientState>;
}

export type MedCategory =
  | 'induction'
  | 'opioid'
  | 'paralytic'
  | 'reversal'
  | 'vasopressor'
  | 'antiarrhythmic'
  | 'volatile'
  | 'bronchodilator'
  | 'emergency'
  | 'fluid'
  | 'other';

export interface ActionLog {
  id: string;
  elapsedSeconds: number;
  actionType: 'medication' | 'airway' | 'positioning' | 'monitoring' | 'system' | 'vitals' | 'ventilator' | 'fluid';
  description: string;
  details?: Record<string, unknown>;
export interface AirwayIntervention {
  id: string;
  type: string;
  startTime: number; // elapsed seconds
  onset: number; // seconds to reach full effect (typically 2-5 seconds)
  targetState: Partial<PatientState>; // final state changes
}

  timestamp: Date;
}

export interface AirwayIntervention {
  id: string;
  type: string;
  startTime: number; // elapsed seconds
  onset: number; // seconds to reach full effect (typically 2-5 seconds)
  targetState: Partial<PatientState>; // final state changes
}

export interface Scenario {
  id: string;
  name: string;
  category: ScenarioCategory;
  description: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  initialState: Partial<PatientState>;
  triggerDelay?: number; // seconds before crisis starts
  triggerEvent?: (state: PatientState) => Partial<PatientState>;
  successCriteria: (state: PatientState, logs: ActionLog[]) => boolean;
  failState: (state: PatientState) => boolean;
  hints: string[];
  patientInfo: PatientInfo;
}

export type ScenarioCategory =
  | 'airway'
  | 'cardiovascular'
  | 'metabolic'
  | 'neuro'
  | 'routine';

export interface PatientInfo {
  name: string;
  age: number;
  weight: number; // kg
  height: number; // cm
  asa: 1 | 2 | 3 | 4 | 5;
  allergies: string[];
  procedure: string;
}

export interface SimSession {
  id: string;
  scenarioId: string;
  scenarioName: string;
  startedAt: Date;
  elapsedSeconds: number;
  outcome: 'in_progress' | 'success' | 'failure';
}

export interface MonitorModule {
  id: string;
  label: string;
  enabled: boolean;
  essential: boolean;
}
