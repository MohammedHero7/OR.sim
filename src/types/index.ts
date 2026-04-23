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
  isApneic: boolean;
  isIntubated: boolean;
  isParalyzed: boolean;
  isMasked: boolean;
  isArrested: boolean;
  rhythm: RhythmType;
  stSegment: number; // deviation in mm
  fasciculations: boolean;
  seizures: boolean;
  cyanosis: number; // 0-1
  status: 'alive' | 'dead';
  // Pharmacology effects tracking
  activeEffects: ActiveEffect[];
  // Pre-oxygenation factor for SpO2 drop rate
  preoxygenated: boolean;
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
  | 'st_elevation';

export interface ActiveEffect {
  id: string;
  drug: string;
  effect: string;
  startTime: number; // elapsed seconds
  duration: number; // seconds
  magnitude: number; // 0-1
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
  | 'emergency'
  | 'other';

export interface ActionLog {
  id: string;
  elapsedSeconds: number;
  actionType: 'medication' | 'airway' | 'positioning' | 'monitoring' | 'system' | 'vitals';
  description: string;
  details?: Record<string, unknown>;
  timestamp: Date;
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
