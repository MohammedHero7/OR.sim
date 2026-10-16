export interface PatientState {
  hr: number;
  bpSys: number;
  bpDia: number;
  map: number;
  spo2: number;
  etco2: number;
  rr: number;
  bis: number;
  tof: number; // 0-4 number of present twitches
  tofRatio: number; // 0-1 train-of-four ratio (T4/T1) — only meaningful for nondepolarizing block
  nmbType: 'depolarizing' | 'nondepolarizing' | null; // type of neuromuscular block (depol = succ; no fade)
  temp: number; // Celsius
  glucose: number; // mg/dL
  peakPressure: number; // cm H2O (ventilator peak inspiratory pressure)
  isApneic: boolean;
  isIntubated: boolean;
  isParalyzed: boolean;
  isMasked: boolean;
  isArrested: boolean;
  isBronchospasm: boolean;
  isLaryngospasm: boolean; // glottic closure — usually triggered by intubation w/o paralytic, light anesthesia
  isVentilating: boolean; // mechanical ventilator active
  rhythm: RhythmType;
  stSegment: number; // deviation in mm
  fasciculations: boolean;
  seizures: boolean;
  sweating: boolean;
  pupilSize: number; // mm; 2 = pinpoint (opioid), 4 = normal, 7 = dilated
  cyanosis: number; // 0-1
  pallor: number; // 0-1 (shock/anemia)
  flushing: number; // 0-1 (anaphylaxis/histamine)
  status: 'alive' | 'dead';
  activeEffects: ActiveEffect[];
  airwayInterventions: AirwayIntervention[];
  preoxygenated: boolean;
  fio2: number; // 0.21 - 1.0
  // --- Mechanical ventilator settings (only meaningful when isVentilating=true) ---
  ventMode: VentMode;
  ventRR: number; // breaths per minute (set rate)
  ventTV: number; // tidal volume mL (VC mode)
  ventPinsp: number; // inspiratory pressure cm H2O (PC / PSV)
  ventPEEP: number; // cm H2O
  ventIE: number; // I:E ratio expressed as 1:x (so 2 means 1:2)
  // --- Inhalation agent end-tidal % ---
  etSevoflurane: number; // expired %, e.g. 1.8
  etIsoflurane: number;
  etDesflurane: number;
  etN2O: number; // %
  // --- Advanced Hemodynamics ---
  svr: number; // dyne·s/cm⁵ (Normal 800 - 1200)
  co: number; // L/min (Normal 4 - 8)
  cvp: number; // mmHg (Normal 2 - 6)
  sv: number; // mL (Stroke volume)
  // --- Advanced Neurology ---
  icp: number; // mmHg (Normal < 15)
  cpp: number; // mmHg (MAP - ICP)
  isAutoregulationBroken: boolean; // if true, CPP directly follows MAP
  // --- Patient baseline (the scenario's starting vitals). Untreated vitals drift back
  // toward these, not toward a generic 120/75, so hypertensive / hypovolaemic
  // patients stay that way until treated. Optional → falls back to a healthy adult.
  baselineBpSys?: number;
  baselineBpDia?: number;
  baselineHr?: number;
}

export type VentMode = 'VC' | 'PC' | 'PSV' | 'SIMV';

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
  duration: number; // seconds
  magnitude: number; // 0-1
  targetState: Partial<PatientState>; // flags / non-numeric state applied while active (and numeric targets for legacy effects)
  delta?: Record<string, number>; // numeric changes at full effect; applied via the envelope so drugs stack and wear off
  applied?: Record<string, number>; // amount of each delta already applied to the state
  decayStart?: number; // seconds after start at which wear-off begins (default 60% of duration)
}

export interface AirwayIntervention {
  id: string;
  type: string;
  startTime: number; // elapsed seconds
  onset: number; // seconds to reach full effect (typically 2-5 seconds)
  targetState: Partial<PatientState>; // final state changes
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
  // Optional transient burst that decays much faster than the sustained effect (e.g. RSI hypotension).
  transientEffects?: (state: PatientState, speed: 'fast' | 'slow', dose: number) => TransientEffect | null;
  // Optional informational fields used by the Library.
  classLabel?: string; // e.g. "GABA-A potentiator", "μ-opioid agonist"
  imageUrl?: string;
  details?: string; // long form library blurb
}

export interface DrugDetail {
  mechanism: string;
  pharmacokinetics: string;
  indications: string[];
  contraindications: string[];
  sideEffects: string[];
  complications: string[];
  monitoring?: string[];
  pearls?: string[];
  references?: string[];
}

export interface TransientEffect {
  state: Partial<PatientState>;
  duration: number; // seconds
  onset?: number; // seconds (default 5)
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
  scriptedEvents?: ScriptedEvent[]; // authored timeline (custom scenarios)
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
  /** 3D model ID, e.g. "PT_AM_1", "PT_AF_2", "PT_C_1" (see patientModels.ts). */
  modelId?: string;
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

export interface AlarmLimits {
  hrLow: number;
  hrHigh: number;
  bpSysLow: number;
  bpSysHigh: number;
  spo2Low: number;
  etco2Low: number;
  etco2High: number;
}

export type AlarmPriority = 'none' | 'low' | 'medium' | 'high';

export interface ScenarioScore {
  scenarioId: string;
  scenarioName: string;
  highestScore: number;
  completedAt: Date;
  success: boolean;
}

// ─ Custom Scenario Builder Types ─────────────────────────────────────────

export type ScriptedEventType = 'medication' | 'airway' | 'trigger' | 'timed_state_change';

interface ScriptedEventBase {
  id: string;
  atSeconds: number;
}

export interface ScriptedMedicationEvent extends ScriptedEventBase {
  type: 'medication';
  medId: string;
  dose: number;
  speed: 'fast' | 'slow';
}

export interface ScriptedAirwayEvent extends ScriptedEventBase {
  type: 'airway';
  action: string;
}

export type TriggerOperator = '<' | '<=' | '>' | '>=' | '==';

export interface ScriptedTriggerEvent extends ScriptedEventBase {
  type: 'trigger';
  conditionVital: string;
  conditionOperator: TriggerOperator;
  conditionValue: number | boolean;
  statePatch: Partial<PatientState>;
  oneShot: boolean;
  label?: string;
}

export interface ScriptedTimedStateChange extends ScriptedEventBase {
  type: 'timed_state_change';
  statePatch: Partial<PatientState>;
  label?: string;
}

export type ScriptedEvent =
  | ScriptedMedicationEvent
  | ScriptedAirwayEvent
  | ScriptedTriggerEvent
  | ScriptedTimedStateChange;

export interface SuccessCriterion {
  type: 'vital_reaches' | 'action_performed' | 'medication_given' | 'any_of' | 'all_of';
  vital?: keyof PatientState;
  operator?: TriggerOperator;
  value?: number | boolean;
  actionFragment?: string;
  medId?: string;
  children?: SuccessCriterion[];
}

export interface CustomScenario {
  id: string;
  name: string;
  category: ScenarioCategory;
  description: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  initialState: Partial<PatientState>;
  scriptedEvents: ScriptedEvent[];
  successCriteria: SuccessCriterion;
  hints: string[];
  patientInfo: PatientInfo;
  createdBy: string;
  groupId?: string;
}

export interface SerializedActionLog {
  id: string;
  elapsedSeconds: number;
  actionType: string;
  description: string;
  details?: Record<string, unknown>;
  timestamp: string;
}

export interface CaseAttempt {
  id: string;
  caseId: string;
  groupId: string;
  userId: string;
  displayName: string;
  scenarioId: string;
  score: number;
  success: boolean;
  actionLogs: SerializedActionLog[];
  elapsedSeconds: number;
  completedAt: string;
}
