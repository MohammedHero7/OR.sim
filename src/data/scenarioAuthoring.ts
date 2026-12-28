// Authoring catalog for the custom scenario builder: which patient parameters
// can be scripted, the airway / procedure actions the engine understands, a
// library of ready-made complications, templates built from the case library,
// and the validation + plain-language summaries shown while authoring.

import {
  CustomScenario,
  MedCategory,
  Medication,
  PatientInfo,
  PatientState,
  RhythmType,
  Scenario,
  ScenarioCategory,
  ScriptedEvent,
  ScriptedEventType,
  SuccessCriterion,
  TriggerOperator,
} from '../types';
import { baseState } from './scenarios';
import { MEDICATIONS, getMedById } from './pharmacology';

export const BASELINE: PatientState = baseState();

// ─── Patient parameters ─────────────────────────────────────────────────────

export type NumericKey =
  | 'hr' | 'bpSys' | 'bpDia' | 'stSegment'
  | 'spo2' | 'etco2' | 'rr' | 'fio2' | 'peakPressure'
  | 'bis' | 'tof' | 'temp' | 'glucose' | 'pupilSize' | 'icp'
  | 'cyanosis' | 'pallor' | 'flushing';

export type FlagKey =
  | 'isIntubated' | 'isVentilating' | 'isMasked' | 'isApneic' | 'isParalyzed' | 'preoxygenated'
  | 'isBronchospasm' | 'isLaryngospasm' | 'isArrested' | 'seizures' | 'sweating' | 'fasciculations';

export type PatchKey = NumericKey | FlagKey | 'rhythm';

export type FieldGroup = 'hemodynamics' | 'respiratory' | 'neuro' | 'signs';

export const FIELD_GROUP_LABELS: Record<FieldGroup, string> = {
  hemodynamics: 'Hemodynamics',
  respiratory: 'Respiratory',
  neuro: 'Neuro / metabolic',
  signs: 'Clinical signs',
};

export interface NumericField {
  key: NumericKey;
  label: string;
  short: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  group: FieldGroup;
  color?: string;
  /** Display multiplier — 0–1 intensities are shown as percentages. */
  scale?: number;
}

export const NUMERIC_FIELDS: NumericField[] = [
  { key: 'hr', label: 'Heart rate', short: 'HR', unit: 'bpm', min: 0, max: 250, step: 1, group: 'hemodynamics', color: '#17794A' },
  { key: 'bpSys', label: 'Systolic BP', short: 'SBP', unit: 'mmHg', min: 0, max: 260, step: 1, group: 'hemodynamics', color: '#BE1E2D' },
  { key: 'bpDia', label: 'Diastolic BP', short: 'DBP', unit: 'mmHg', min: 0, max: 160, step: 1, group: 'hemodynamics', color: '#BE1E2D' },
  { key: 'stSegment', label: 'ST deviation', short: 'ST', unit: 'mm', min: -5, max: 8, step: 0.5, group: 'hemodynamics' },
  { key: 'spo2', label: 'SpO₂', short: 'SpO₂', unit: '%', min: 0, max: 100, step: 1, group: 'respiratory', color: '#0B7A9E' },
  { key: 'etco2', label: 'EtCO₂', short: 'EtCO₂', unit: 'mmHg', min: 0, max: 120, step: 1, group: 'respiratory', color: '#8A5800' },
  { key: 'rr', label: 'Respiratory rate', short: 'RR', unit: '/min', min: 0, max: 60, step: 1, group: 'respiratory' },
  { key: 'fio2', label: 'FiO₂', short: 'FiO₂', unit: '%', min: 0.21, max: 1, step: 0.01, group: 'respiratory', scale: 100 },
  { key: 'peakPressure', label: 'Peak airway pressure', short: 'PIP', unit: 'cmH₂O', min: 0, max: 60, step: 1, group: 'respiratory' },
  { key: 'bis', label: 'BIS', short: 'BIS', unit: '', min: 0, max: 100, step: 1, group: 'neuro', color: '#6B46C1' },
  { key: 'tof', label: 'Train-of-four count', short: 'TOF', unit: '/4', min: 0, max: 4, step: 1, group: 'neuro' },
  { key: 'temp', label: 'Temperature', short: 'Temp', unit: '°C', min: 30, max: 43, step: 0.1, group: 'neuro' },
  { key: 'glucose', label: 'Glucose', short: 'Glu', unit: 'mg/dL', min: 20, max: 600, step: 1, group: 'neuro' },
  { key: 'pupilSize', label: 'Pupil size', short: 'Pupils', unit: 'mm', min: 1, max: 8, step: 0.5, group: 'neuro' },
  { key: 'icp', label: 'Intracranial pressure', short: 'ICP', unit: 'mmHg', min: 0, max: 60, step: 1, group: 'neuro' },
  { key: 'cyanosis', label: 'Cyanosis', short: 'Cyanosis', unit: '%', min: 0, max: 1, step: 0.05, group: 'signs', scale: 100 },
  { key: 'pallor', label: 'Pallor', short: 'Pallor', unit: '%', min: 0, max: 1, step: 0.05, group: 'signs', scale: 100 },
  { key: 'flushing', label: 'Flushing', short: 'Flushing', unit: '%', min: 0, max: 1, step: 0.05, group: 'signs', scale: 100 },
];

export interface FlagField {
  key: FlagKey;
  label: string;
  group: 'airway' | 'crisis';
}

export const FLAG_FIELDS: FlagField[] = [
  { key: 'isIntubated', label: 'Intubated', group: 'airway' },
  { key: 'isVentilating', label: 'Mechanically ventilated', group: 'airway' },
  { key: 'isMasked', label: 'Mask ventilation', group: 'airway' },
  { key: 'isApneic', label: 'Apnoeic', group: 'airway' },
  { key: 'isParalyzed', label: 'Paralysed (NMB)', group: 'airway' },
  { key: 'preoxygenated', label: 'Pre-oxygenated', group: 'airway' },
  { key: 'isBronchospasm', label: 'Bronchospasm', group: 'crisis' },
  { key: 'isLaryngospasm', label: 'Laryngospasm', group: 'crisis' },
  { key: 'isArrested', label: 'Cardiac arrest', group: 'crisis' },
  { key: 'seizures', label: 'Seizures', group: 'crisis' },
  { key: 'sweating', label: 'Diaphoresis', group: 'crisis' },
  { key: 'fasciculations', label: 'Fasciculations', group: 'crisis' },
];

export const RHYTHMS: { id: RhythmType; label: string; short: string }[] = [
  { id: 'nsr', label: 'Normal sinus rhythm', short: 'NSR' },
  { id: 'bradycardia', label: 'Sinus bradycardia', short: 'Brady' },
  { id: 'tachycardia', label: 'Sinus tachycardia', short: 'Tachy' },
  { id: 'afib', label: 'Atrial fibrillation', short: 'AF' },
  { id: 'svt', label: 'Supraventricular tachycardia', short: 'SVT' },
  { id: 'vt', label: 'Ventricular tachycardia', short: 'VT' },
  { id: 'vfib', label: 'Ventricular fibrillation', short: 'VF' },
  { id: 'asystole', label: 'Asystole', short: 'Asystole' },
  { id: 'pea', label: 'Pulseless electrical activity', short: 'PEA' },
  { id: 'peaked_t', label: 'Peaked T waves (hyperkalaemia)', short: 'Peaked T' },
  { id: 'st_elevation', label: 'ST elevation', short: 'ST↑' },
  { id: 'paced', label: 'Paced rhythm', short: 'Paced' },
];

export const PATCH_KEY_ORDER: PatchKey[] = [
  ...NUMERIC_FIELDS.map((f) => f.key),
  'rhythm',
  ...FLAG_FIELDS.map((f) => f.key),
];

export const numericField = (key: string): NumericField | undefined =>
  NUMERIC_FIELDS.find((f) => f.key === key);
export const flagField = (key: string): FlagField | undefined =>
  FLAG_FIELDS.find((f) => f.key === key);
export const rhythmLabel = (id: string): string =>
  RHYTHMS.find((r) => r.id === id)?.label ?? id;

export function formatValue(field: NumericField, value: number): string {
  const shown = value * (field.scale ?? 1);
  const decimals = field.scale ? 0 : Number.isInteger(field.step) ? 0 : 1;
  return shown.toFixed(decimals);
}

/** "86%", "38.8°C", "72 mmHg" — tight units hug the number. */
export function withUnit(value: string | number, unit: string): string {
  if (!unit) return String(value);
  return /^[%°/]/.test(unit) ? `${value}${unit}` : `${value} ${unit}`;
}

/** Vitals a trigger or objective can watch. MAP is derived, so it is
 *  watchable but never set directly. */
export const CONDITION_FIELDS: { key: string; label: string; unit: string }[] = [
  { key: 'spo2', label: 'SpO₂', unit: '%' },
  { key: 'hr', label: 'Heart rate', unit: 'bpm' },
  { key: 'bpSys', label: 'Systolic BP', unit: 'mmHg' },
  { key: 'bpDia', label: 'Diastolic BP', unit: 'mmHg' },
  { key: 'map', label: 'Mean arterial pressure', unit: 'mmHg' },
  { key: 'etco2', label: 'EtCO₂', unit: 'mmHg' },
  { key: 'rr', label: 'Respiratory rate', unit: '/min' },
  { key: 'temp', label: 'Temperature', unit: '°C' },
  { key: 'bis', label: 'BIS', unit: '' },
  { key: 'tof', label: 'Train-of-four count', unit: '/4' },
  { key: 'peakPressure', label: 'Peak airway pressure', unit: 'cmH₂O' },
  { key: 'glucose', label: 'Glucose', unit: 'mg/dL' },
  { key: 'stSegment', label: 'ST deviation', unit: 'mm' },
];

export const conditionField = (key: string) => CONDITION_FIELDS.find((f) => f.key === key);

export const OPERATORS: { id: TriggerOperator; label: string }[] = [
  { id: '<', label: 'falls below' },
  { id: '<=', label: 'is at or below' },
  { id: '>', label: 'rises above' },
  { id: '>=', label: 'is at or above' },
  { id: '==', label: 'equals' },
];

export const OPERATOR_SYMBOL: Record<TriggerOperator, string> = {
  '<': '<', '<=': '≤', '>': '>', '>=': '≥', '==': '=',
};

// ─── Airway / procedure actions ─────────────────────────────────────────────
// `id` must match a case in SimulationContext.performAirwayAction. `logFragment`
// is a lowercase substring of the action-log line the engine writes for it, so
// "action performed" objectives can match what the trainee actually did.

export interface AirwayActionDef {
  id: string;
  label: string;
  detail: string;
  group: 'Airway' | 'Breathing' | 'Circulation';
  logFragment: string;
}

export const AIRWAY_ACTIONS: AirwayActionDef[] = [
  { id: 'preoxygenate', label: 'Pre-oxygenate', detail: '100% O₂ via non-rebreather', group: 'Airway', logFragment: 'pre-oxygenation' },
  { id: 'mask_ventilate', label: 'Bag-mask ventilation', detail: 'BVM / CPAP with tight seal', group: 'Airway', logFragment: 'bag-mask ventilation' },
  { id: 'jaw_thrust', label: 'Jaw thrust / Larson', detail: 'Clears partial laryngospasm', group: 'Airway', logFragment: 'jaw-thrust' },
  { id: 'intubate', label: 'Intubate', detail: 'Direct laryngoscopy + ETT', group: 'Airway', logFragment: 'endotracheal intubation' },
  { id: 'extubate', label: 'Extubate', detail: 'Remove ETT', group: 'Airway', logFragment: 'extubation' },
  { id: 'remove_mask', label: 'Remove mask', detail: 'Return to room air', group: 'Airway', logFragment: 'mask removed' },
  { id: 'surgical_airway', label: 'Surgical airway', detail: 'Cricothyrotomy', group: 'Airway', logFragment: 'surgical airway' },
  { id: 'start_vent', label: 'Start ventilator', detail: 'VC, TV 8 mL/kg', group: 'Breathing', logFragment: 'mechanical ventilation started' },
  { id: 'stop_vent', label: 'Stop ventilator', detail: 'Disconnect mechanical ventilation', group: 'Breathing', logFragment: 'ventilation stopped' },
  { id: 'needle_decompression', label: 'Needle decompression', detail: '14 g, 2nd ICS MCL', group: 'Breathing', logFragment: 'needle decompression' },
  { id: 'chest_tube', label: 'Chest tube', detail: '5th ICS MAL', group: 'Breathing', logFragment: 'chest tube' },
  { id: 'cpr', label: 'Start CPR', detail: '100–120 compressions/min', group: 'Circulation', logFragment: 'cpr initiated' },
  { id: 'defibrillate', label: 'Defibrillate', detail: '200 J biphasic', group: 'Circulation', logFragment: 'defibrillation' },
  { id: 'cardiovert', label: 'Synchronised cardioversion', detail: '100 J sync', group: 'Circulation', logFragment: 'cardioversion' },
  { id: 'pace', label: 'Transcutaneous pacing', detail: 'Paced @ 72 bpm', group: 'Circulation', logFragment: 'pacing' },
];

export const airwayAction = (id: string) => AIRWAY_ACTIONS.find((a) => a.id === id);

/** Action ids written by the previous builder, mapped onto engine ids. */
const LEGACY_AIRWAY_IDS: Record<string, string> = {
  mask: 'mask_ventilate',
  cricothyrotomy: 'surgical_airway',
  'jaw-thrust': 'jaw_thrust',
};

// ─── Medications ────────────────────────────────────────────────────────────

export const MED_CATEGORY_LABELS: Record<MedCategory, string> = {
  induction: 'Induction / hypnotics',
  opioid: 'Opioids',
  paralytic: 'Muscle relaxants',
  reversal: 'Reversals',
  vasopressor: 'Vasopressors / inotropes',
  antiarrhythmic: 'Antiarrhythmics',
  volatile: 'Volatile agents',
  bronchodilator: 'Bronchodilators',
  emergency: 'Emergency drugs',
  fluid: 'Fluids',
  other: 'Adjuncts',
};

export const MED_GROUPS: { category: MedCategory; label: string; meds: Medication[] }[] =
  (Object.keys(MED_CATEGORY_LABELS) as MedCategory[])
    .map((category) => ({
      category,
      label: MED_CATEGORY_LABELS[category],
      meds: MEDICATIONS.filter((m) => m.category === category),
    }))
    .filter((g) => g.meds.length > 0);

/** Charting unit inferred from the drug's reference dose label. */
export function doseUnit(med: Medication | undefined): string {
  if (!med) return 'mg';
  const m = med.doseLabel.match(/(mcg|mEq|mg|mL|units?|U\b|g\b|%)/);
  if (!m) return 'mg';
  return m[1] === 'U' || m[1] === 'unit' ? 'units' : m[1];
}

export const medName = (id: string) => getMedById(id)?.name ?? '';

const roundDose = (x: number) => (x >= 100 ? Math.round(x / 5) * 5 : x >= 10 ? Math.round(x) : Math.round(x * 10) / 10);

/** Weight-based bolus range from a "1.5–2.5 mg/kg" style label. Infusion rates
 *  (mcg/kg/min, /hr) are skipped — they aren't a single push. */
export function suggestDose(med: Medication | undefined, weightKg: number): { low: number; high: number; unit: string } | null {
  if (!med || !(weightKg > 0)) return null;
  const m = med.doseLabel.match(/([\d.]+)(?:\s*[–-]\s*([\d.]+))?\s*(mcg|mEq|mg|mL|g|units?|U)\/kg(?!\s*\/)/);
  if (!m) return null;
  const lo = parseFloat(m[1]);
  const hi = m[2] ? parseFloat(m[2]) : lo;
  if (!Number.isFinite(lo)) return null;
  const unit = m[3] === 'U' || m[3] === 'unit' ? 'units' : m[3];
  return { low: roundDose(lo * weightKg), high: roundDose(hi * weightKg), unit };
}

// ─── Event types ────────────────────────────────────────────────────────────

export const EVENT_TYPES: Record<ScriptedEventType, { label: string; noun: string; color: string; description: string }> = {
  medication: {
    label: 'Medication',
    noun: 'medication',
    color: '#0B7A9E',
    description: 'A drug given at a set time — e.g. the antibiotic that triggers anaphylaxis.',
  },
  airway: {
    label: 'Airway / procedure',
    noun: 'procedure',
    color: '#17794A',
    description: 'An airway, breathing or resuscitation action performed by the team.',
  },
  timed_state_change: {
    label: 'Physiology change',
    noun: 'physiology change',
    color: '#8A5800',
    description: 'The patient deteriorates (or improves) at a set time.',
  },
  trigger: {
    label: 'Conditional trigger',
    noun: 'trigger',
    color: '#6B46C1',
    description: 'Reacts to the trainee: when a vital crosses a threshold, apply changes.',
  },
};

export function createEvent(type: ScriptedEventType, atSeconds: number): ScriptedEvent {
  const base = { id: crypto.randomUUID(), atSeconds: Math.max(0, Math.round(atSeconds)) };
  switch (type) {
    case 'medication':
      return { ...base, type, medId: '', dose: 0, speed: 'slow' };
    case 'airway':
      return { ...base, type, action: '' };
    case 'timed_state_change':
      return { ...base, type, statePatch: {}, label: '' };
    case 'trigger':
      return {
        ...base,
        type,
        conditionVital: 'spo2',
        conditionOperator: '<',
        conditionValue: 90,
        oneShot: true,
        statePatch: {},
        label: '',
      };
  }
}

// ─── Complication library ───────────────────────────────────────────────────
// Physiology patches lifted from the built-in case library so authored crises
// look the way the engine's own scenarios do.

export interface ComplicationPreset {
  id: string;
  label: string;
  description: string;
  category: ScenarioCategory;
  patch: Partial<PatientState>;
}

export const COMPLICATIONS: ComplicationPreset[] = [
  { id: 'hypotension', label: 'Hypotension', description: 'Vasodilatory drop to ~70 systolic', category: 'cardiovascular',
    patch: { bpSys: 72, bpDia: 40, hr: 104 } },
  { id: 'hemorrhage', label: 'Haemorrhagic shock', description: 'Major blood loss, tachycardic and pale', category: 'cardiovascular',
    patch: { bpSys: 58, bpDia: 30, hr: 138, spo2: 91, rhythm: 'tachycardia', pallor: 0.6 } },
  { id: 'anaphylaxis', label: 'Anaphylaxis', description: 'Collapse, bronchospasm, flushing', category: 'cardiovascular',
    patch: { bpSys: 48, bpDia: 22, hr: 145, spo2: 88, rr: 28, rhythm: 'tachycardia', isBronchospasm: true, flushing: 0.8, peakPressure: 42 } },
  { id: 'bradycardia', label: 'Bradycardia', description: 'HR high 30s with hypotension', category: 'cardiovascular',
    patch: { rhythm: 'bradycardia', hr: 38, bpSys: 82, bpDia: 46 } },
  { id: 'svt', label: 'SVT', description: 'Narrow-complex tachycardia ~185', category: 'cardiovascular',
    patch: { hr: 185, bpSys: 90, bpDia: 55, rhythm: 'svt' } },
  { id: 'vfib', label: 'VF arrest', description: 'Pulseless VF, no output', category: 'cardiovascular',
    patch: { isArrested: true, rhythm: 'vfib', bpSys: 0, bpDia: 0, etco2: 0, hr: 0, spo2: 70 } },
  { id: 'ischemia', label: 'Myocardial ischaemia', description: 'ST elevation, falling BP', category: 'cardiovascular',
    patch: { rhythm: 'st_elevation', stSegment: 4, bpSys: 88, bpDia: 52, hr: 105 } },
  { id: 'desaturation', label: 'Desaturation', description: 'SpO₂ mid-80s with cyanosis', category: 'airway',
    patch: { spo2: 86, cyanosis: 0.35 } },
  { id: 'bronchospasm', label: 'Bronchospasm', description: 'High PIP, shark-fin capnogram', category: 'airway',
    patch: { isBronchospasm: true, spo2: 90, peakPressure: 45, etco2: 52, hr: 118 } },
  { id: 'laryngospasm', label: 'Laryngospasm', description: 'Glottic closure, stridor', category: 'airway',
    patch: { isLaryngospasm: true, spo2: 92, rr: 20, hr: 105, peakPressure: 28 } },
  { id: 'tension_ptx', label: 'Tension pneumothorax', description: 'Obstructive shock, high PIP', category: 'airway',
    patch: { bpSys: 70, bpDia: 40, spo2: 84, hr: 118, peakPressure: 48 } },
  { id: 'malignant_hyperthermia', label: 'Malignant hyperthermia', description: 'Rising EtCO₂ and temperature', category: 'metabolic',
    patch: { hr: 115, etco2: 68, temp: 38.8, sweating: true } },
  { id: 'hyperkalemia', label: 'Hyperkalaemia', description: 'Peaked T waves, bradycardia', category: 'metabolic',
    patch: { rhythm: 'peaked_t', hr: 52, bpSys: 88, bpDia: 50 } },
  { id: 'hypoglycemia', label: 'Hypoglycaemia', description: 'Glucose ~40, diaphoretic', category: 'metabolic',
    patch: { glucose: 42, sweating: true, hr: 108 } },
  { id: 'last', label: 'LAST', description: 'Seizures progressing to VT', category: 'neuro',
    patch: { seizures: true, rhythm: 'vt', hr: 165, bpSys: 75, bpDia: 40 } },
  { id: 'high_spinal', label: 'High spinal', description: 'Apnoea, brady, profound hypotension', category: 'neuro',
    patch: { isApneic: true, bpSys: 55, bpDia: 28, hr: 38, spo2: 89, rhythm: 'bradycardia' } },
  { id: 'opioid_narcosis', label: 'Opioid narcosis', description: 'RR 3, pinpoint pupils', category: 'neuro',
    patch: { rr: 3, spo2: 82, bis: 52, pupilSize: 2 } },
];

/** Where the case begins — replaces the starting state wholesale. */
export const STARTING_PHASES: { id: string; label: string; description: string; patch: Partial<PatientState> }[] = [
  { id: 'awake', label: 'Awake, pre-induction', description: 'Simulator defaults on room air', patch: {} },
  { id: 'maintenance', label: 'Anaesthetised & ventilated', description: 'Intubated, paralysed, BIS 45', patch: {
    isIntubated: true, isVentilating: true, isParalyzed: true, tof: 0, bis: 45, fio2: 0.5, rr: 12 } },
  { id: 'emergence', label: 'End of surgery', description: 'Intubated, TOF 2/4, ready to wake', patch: {
    isIntubated: true, isVentilating: true, isParalyzed: true, tof: 2, bis: 45, rr: 6, fio2: 0.4 } },
  { id: 'pacu', label: 'Recovery (PACU)', description: 'Extubated, drowsy, supplemental O₂', patch: {
    bis: 78, fio2: 0.35, rr: 12 } },
];

// ─── Patches ────────────────────────────────────────────────────────────────

export function patchEntries(patch: Partial<PatientState>): [PatchKey, unknown][] {
  const record = patch as Record<string, unknown>;
  const known = PATCH_KEY_ORDER.filter((k) => k in record).map((k) => [k, record[k]] as [PatchKey, unknown]);
  return known;
}

export function describePatchEntry(key: string, value: unknown): string {
  const nf = numericField(key);
  if (nf && typeof value === 'number') return `${nf.short} ${withUnit(formatValue(nf, value), nf.unit)}`;
  if (key === 'rhythm') return RHYTHMS.find((r) => r.id === value)?.short ?? String(value);
  const ff = flagField(key);
  if (ff) return `${ff.label} ${value ? 'on' : 'off'}`;
  return `${key} ${String(value)}`;
}

export function summarizePatch(patch: Partial<PatientState>, max = 4): string {
  const entries = patchEntries(patch);
  if (entries.length === 0) return 'No changes yet';
  const parts = entries.slice(0, max).map(([k, v]) => describePatchEntry(k, v));
  if (entries.length > max) parts.push(`+${entries.length - max} more`);
  return parts.join(' · ');
}

/** Drop anything the builder cannot edit (e.g. derived MAP). */
export function pickPatchKeys(state: Partial<PatientState>): Partial<PatientState> {
  const out: Record<string, unknown> = {};
  for (const key of PATCH_KEY_ORDER) {
    const v = (state as Record<string, unknown>)[key];
    if (v !== undefined) out[key] = v;
  }
  return out as Partial<PatientState>;
}

/** Only the keys that differ from the simulator baseline. */
export function diffFromBaseline(state: Partial<PatientState>): Partial<PatientState> {
  const out: Record<string, unknown> = {};
  const base = BASELINE as unknown as Record<string, unknown>;
  for (const key of PATCH_KEY_ORDER) {
    const v = (state as Record<string, unknown>)[key];
    if (v !== undefined && v !== base[key]) out[key] = v;
  }
  return out as Partial<PatientState>;
}

// ─── Time ───────────────────────────────────────────────────────────────────

export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Accepts "m:ss", "mm:ss" or plain seconds. */
export function parseClock(text: string): number | null {
  const t = text.trim();
  if (/^\d+$/.test(t)) return parseInt(t, 10);
  const m = t.match(/^(\d+):([0-5]?\d)$/);
  if (!m) return null;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

// ─── Event summaries ────────────────────────────────────────────────────────

export function describeEvent(evt: ScriptedEvent): { title: string; detail: string } {
  switch (evt.type) {
    case 'medication': {
      const med = getMedById(evt.medId);
      if (!med) return { title: 'Medication', detail: 'Choose a drug' };
      const dose = evt.dose > 0 ? `${evt.dose} ${doseUnit(med)}` : 'Dose not set';
      return { title: med.name, detail: `${dose} · ${evt.speed === 'fast' ? 'rapid push' : 'slow push'}` };
    }
    case 'airway': {
      const action = airwayAction(evt.action);
      if (!action) return { title: 'Airway / procedure', detail: evt.action ? `Unsupported action "${evt.action}"` : 'Choose an action' };
      return { title: action.label, detail: action.detail };
    }
    case 'timed_state_change':
      return { title: evt.label?.trim() || 'Physiology change', detail: summarizePatch(evt.statePatch, 3) };
    case 'trigger': {
      const field = conditionField(evt.conditionVital);
      const cond = `When ${field?.label ?? evt.conditionVital} ${OPERATOR_SYMBOL[evt.conditionOperator] ?? evt.conditionOperator} ${withUnit(String(evt.conditionValue), field?.unit ?? '')}`;
      return { title: evt.label?.trim() || cond, detail: evt.label?.trim() ? `${cond} → ${summarizePatch(evt.statePatch, 2)}` : `→ ${summarizePatch(evt.statePatch, 3)}` };
    }
  }
}

// ─── Objectives ─────────────────────────────────────────────────────────────

export function describeCriterion(c: SuccessCriterion): string {
  switch (c.type) {
    case 'vital_reaches': {
      const f = c.vital ? conditionField(c.vital) : undefined;
      const op = OPERATORS.find((o) => o.id === c.operator);
      return `${f?.label ?? c.vital ?? 'A vital'} ${op?.label ?? c.operator ?? ''} ${withUnit(String(c.value ?? ''), f?.unit ?? '')}`.trim();
    }
    case 'medication_given':
      return `${medName(c.medId ?? '') || 'A drug'} is given`;
    case 'action_performed': {
      const action = AIRWAY_ACTIONS.find((a) => a.logFragment === c.actionFragment);
      return action ? `${action.label} is performed` : `Log mentions "${c.actionFragment ?? ''}"`;
    }
    case 'all_of':
    case 'any_of':
      return `${c.type === 'all_of' ? 'All' : 'Any'} of ${c.children?.length ?? 0} conditions`;
  }
}

// ─── Draft ──────────────────────────────────────────────────────────────────

export type ScenarioDraft = Omit<CustomScenario, 'createdBy' | 'groupId'> & {
  successCriteria: SuccessCriterion & { type: 'all_of' | 'any_of'; children: SuccessCriterion[] };
};

export const DEFAULT_PATIENT: PatientInfo = {
  name: '',
  age: 50,
  weight: 70,
  height: 170,
  asa: 2,
  allergies: ['NKDA'],
  procedure: '',
};

export function blankDraft(): ScenarioDraft {
  return {
    id: crypto.randomUUID(),
    name: '',
    description: '',
    difficulty: 'intermediate',
    category: 'routine',
    initialState: {},
    scriptedEvents: [],
    successCriteria: { type: 'all_of', children: [] },
    hints: [],
    patientInfo: { ...DEFAULT_PATIENT, allergies: [...DEFAULT_PATIENT.allergies] },
  };
}

function normalizeEvent(evt: ScriptedEvent): ScriptedEvent {
  if (evt.type === 'airway' && LEGACY_AIRWAY_IDS[evt.action]) {
    return { ...evt, action: LEGACY_AIRWAY_IDS[evt.action] };
  }
  if ((evt.type === 'timed_state_change' || evt.type === 'trigger') && !evt.statePatch) {
    return { ...evt, statePatch: {} };
  }
  return evt;
}

export function normalizeEvents(events: ScriptedEvent[] | undefined): ScriptedEvent[] {
  return (events ?? []).filter(Boolean).map(normalizeEvent);
}

/** Bring a stored scenario (hand-built, AI-generated or legacy) into the
 *  shape the builder edits. */
export function draftFromCustom(cs: CustomScenario): ScenarioDraft {
  const sc = cs.successCriteria;
  const criteria =
    sc && (sc.type === 'all_of' || sc.type === 'any_of')
      ? { type: sc.type, children: [...(sc.children ?? [])] }
      : { type: 'all_of' as const, children: sc ? [sc] : [] };
  return {
    id: cs.id,
    name: cs.name ?? '',
    description: cs.description ?? '',
    difficulty: cs.difficulty ?? 'intermediate',
    category: cs.category ?? 'routine',
    initialState: { ...(cs.initialState ?? {}) },
    scriptedEvents: normalizeEvents(cs.scriptedEvents),
    successCriteria: criteria,
    hints: [...(cs.hints ?? [])],
    patientInfo: { ...DEFAULT_PATIENT, ...(cs.patientInfo ?? {}), allergies: [...(cs.patientInfo?.allergies ?? [])] },
  };
}

/** Adapt a built-in library case. Its pass logic is code, so objectives start
 *  empty; a delayed crisis becomes a physiology change on the timeline. */
export function draftFromBuiltIn(s: Scenario): ScenarioDraft {
  const events: ScriptedEvent[] = [];
  if (s.triggerDelay && s.triggerEvent) {
    const start = { ...BASELINE, ...s.initialState };
    events.push({
      id: crypto.randomUUID(),
      type: 'timed_state_change',
      atSeconds: s.triggerDelay,
      label: `${s.name} onset`,
      statePatch: pickPatchKeys(s.triggerEvent(start)),
    });
  }
  return {
    ...blankDraft(),
    name: s.name,
    description: s.description,
    difficulty: s.difficulty,
    category: s.category,
    initialState: diffFromBaseline(s.initialState),
    scriptedEvents: events,
    hints: [...s.hints],
    patientInfo: { ...s.patientInfo, allergies: [...s.patientInfo.allergies] },
  };
}

// ─── Validation ─────────────────────────────────────────────────────────────

export type StepId = 'overview' | 'patient' | 'baseline' | 'timeline' | 'objectives' | 'review';

export interface Issue {
  level: 'error' | 'warning';
  step: StepId;
  message: string;
  eventId?: string;
}

export function validateDraft(d: ScenarioDraft): Issue[] {
  const issues: Issue[] = [];
  const err = (step: StepId, message: string, eventId?: string) => issues.push({ level: 'error', step, message, eventId });
  const warn = (step: StepId, message: string, eventId?: string) => issues.push({ level: 'warning', step, message, eventId });

  if (!d.name.trim()) err('overview', 'Give the scenario a name');
  if (!d.description.trim()) warn('overview', 'Add a summary so trainees know what they are walking into');

  const p = d.patientInfo;
  if (!(p.age > 0 && p.age <= 120)) err('patient', 'Patient age must be between 1 and 120');
  if (!(p.weight > 0 && p.weight <= 300)) err('patient', 'Patient weight must be between 1 and 300 kg');
  if (!(p.height > 0 && p.height <= 250)) err('patient', 'Patient height must be between 1 and 250 cm');
  if (!p.procedure.trim()) warn('patient', 'Add the planned procedure');

  const s = { ...BASELINE, ...d.initialState };
  if (s.bpDia >= s.bpSys && s.bpSys > 0) err('baseline', 'Starting diastolic BP must be lower than systolic');

  d.scriptedEvents.forEach((evt) => {
    const n = `${formatClock(evt.atSeconds)} ${EVENT_TYPES[evt.type].label}`;
    switch (evt.type) {
      case 'medication':
        if (!getMedById(evt.medId)) err('timeline', `${n}: choose a drug`, evt.id);
        else if (!(evt.dose > 0)) warn('timeline', `${n}: no dose charted for ${medName(evt.medId)}`, evt.id);
        break;
      case 'airway':
        if (!airwayAction(evt.action)) err('timeline', `${n}: choose a supported action`, evt.id);
        break;
      case 'timed_state_change':
        if (patchEntries(evt.statePatch).length === 0) err('timeline', `${n}: add at least one parameter change`, evt.id);
        break;
      case 'trigger':
        if (!conditionField(evt.conditionVital)) err('timeline', `${n}: choose a vital to watch`, evt.id);
        if (patchEntries(evt.statePatch).length === 0) err('timeline', `${n}: add what happens when the trigger fires`, evt.id);
        break;
    }
  });

  if (d.scriptedEvents.length === 0 && Object.keys(d.initialState).length === 0) {
    warn('timeline', 'The patient starts normal and nothing happens — add a starting problem or an event');
  }

  // Scripted drugs/actions are written to the same action log the trainee's
  // are, so an objective that matches one is satisfied without the trainee.
  const scriptedMeds = new Set(d.scriptedEvents.flatMap((e) => (e.type === 'medication' ? [e.medId] : [])));
  const scriptedLog = d.scriptedEvents.flatMap((e) => (e.type === 'airway' ? [airwayAction(e.action)?.logFragment ?? ''] : []));

  d.successCriteria.children.forEach((c, i) => {
    const n = `Objective ${i + 1}`;
    if (c.type === 'vital_reaches' && (!c.vital || c.value === undefined || c.value === null)) err('objectives', `${n}: complete the vital target`);
    if (c.type === 'medication_given' && !getMedById(c.medId ?? '')) err('objectives', `${n}: choose a drug`);
    if (c.type === 'action_performed' && !c.actionFragment?.trim()) err('objectives', `${n}: choose an action`);
    if (c.type === 'medication_given' && c.medId && scriptedMeds.has(c.medId)) {
      warn('objectives', `${n}: ${medName(c.medId)} is also scripted on the timeline, so it will be met automatically`);
    }
    const fragment = c.actionFragment?.trim().toLowerCase();
    if (c.type === 'action_performed' && fragment && scriptedLog.some((f) => f.includes(fragment))) {
      warn('objectives', `${n}: that action is also scripted on the timeline, so it will be met automatically`);
    }
  });
  if (d.successCriteria.children.length === 0) warn('objectives', 'No objectives — the case passes as long as the patient survives');
  if (d.hints.filter((h) => h.trim()).length === 0) warn('objectives', 'Add at least one hint for trainees who get stuck');

  return issues;
}

/** Final shape written to storage. */
export function draftToCustom(d: ScenarioDraft, createdBy: string, groupId?: string): CustomScenario {
  return {
    ...d,
    name: d.name.trim(),
    description: d.description.trim(),
    hints: d.hints.map((h) => h.trim()).filter(Boolean),
    patientInfo: {
      ...d.patientInfo,
      name: d.patientInfo.name.trim() || 'Patient',
      procedure: d.patientInfo.procedure.trim() || 'General Surgery',
    },
    scriptedEvents: [...d.scriptedEvents].sort((a, b) => a.atSeconds - b.atSeconds),
    createdBy,
    ...(groupId ? { groupId } : {}),
  };
}
