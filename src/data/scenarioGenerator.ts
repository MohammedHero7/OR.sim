// Offline scenario generator. Reads a short free-text case description,
// works out the complication, patient, procedure, timing and difficulty, and
// assembles a complete draft from a clinical playbook per complication. Runs
// entirely in the browser — no AI service, no API key, no cost — and only
// ever emits drugs, actions and parameters the simulator understands.

import { PatientState, Scenario, ScenarioCategory, ScriptedEvent, SuccessCriterion } from '../types';
import { MEDICATIONS, getMedById } from './pharmacology';
import {
  COMPLICATIONS,
  STARTING_PHASES,
  ScenarioDraft,
  blankDraft,
  diffFromBaseline,
  formatClock,
  pickPatchKeys,
  suggestDose,
} from './scenarioAuthoring';

type Difficulty = Scenario['difficulty'];
export type PhaseId = 'awake' | 'maintenance' | 'emergence' | 'pacu';
export type Sex = 'female' | 'male';

// ─── Escalation patches ─────────────────────────────────────────────────────

const HYPOXIC_BRADY: Partial<PatientState> = { hr: 42, rhythm: 'bradycardia', bpSys: 78, bpDia: 42 };
const PEA_ARREST: Partial<PatientState> = { rhythm: 'pea', isArrested: true, hr: 40, bpSys: 0, bpDia: 0, etco2: 8 };
const ASYSTOLE: Partial<PatientState> = { rhythm: 'asystole', isArrested: true, hr: 0, bpSys: 0, bpDia: 0, etco2: 5 };
const VF_ARREST: Partial<PatientState> = { rhythm: 'vfib', isArrested: true, hr: 0, bpSys: 0, bpDia: 0, etco2: 0 };

interface Escalation {
  vital: string;
  op: '<' | '>';
  value: number;
  label: string;
  patch: Partial<PatientState>;
}

const ifHypoxic = (value = 80): Escalation => ({ vital: 'spo2', op: '<', value, label: 'Hypoxic bradycardia', patch: HYPOXIC_BRADY });

// ─── Playbooks ──────────────────────────────────────────────────────────────

const med = (medId: string): SuccessCriterion => ({ type: 'medication_given', medId });
const vital = (v: SuccessCriterion['vital'], operator: SuccessCriterion['operator'], value: number): SuccessCriterion => ({
  type: 'vital_reaches', vital: v, operator, value,
});
const action = (actionFragment: string): SuccessCriterion => ({ type: 'action_performed', actionFragment });

export interface Playbook {
  id: string; // matches a COMPLICATIONS preset
  title: string;
  keywords: RegExp[];
  /** Case-sensitive patterns for acronyms that are also ordinary words. */
  rawKeywords?: RegExp[];
  presentation: string;
  phase: PhaseId;
  onset: number;
  difficulty: Difficulty;
  procedure: string;
  patient: { age: number; sex: Sex; weight: number; asa: 1 | 2 | 3 | 4 | 5 };
  objectives: SuccessCriterion[];
  hints: string[];
  /** Applied from crisis onset: the first for intermediate, all for advanced. */
  escalations: Escalation[];
}

// Ordered by specificity — the first playbook whose keywords match wins, so
// "anaphylaxis with bronchospasm" is anaphylaxis, not bronchospasm.
export const PLAYBOOKS: Playbook[] = [
  {
    id: 'vfib', title: 'VF cardiac arrest',
    keywords: [/\bv-?fib\b/, /\bvf\b/, /ventricular fibrillation/, /cardiac arrest/, /(?<!respiratory\s)\barrest(s|ed)?\b/],
    presentation: 'the monitor shows ventricular fibrillation and there is no cardiac output',
    phase: 'maintenance', onset: 60, difficulty: 'advanced', procedure: 'Coronary Artery Bypass Graft',
    patient: { age: 64, sex: 'male', weight: 90, asa: 4 },
    objectives: [action('defibrillation'), med('epinephrine')],
    hints: ['Call for help and start CPR immediately', 'Defibrillate 200 J biphasic', 'Epinephrine 1 mg IV every 3–5 min', 'Amiodarone 300 mg after the third shock'],
    escalations: [],
  },
  {
    id: 'anaphylaxis', title: 'Anaphylaxis',
    keywords: [/anaphyla/, /allergic reaction/, /urticaria/, /\bhives\b/],
    presentation: 'the patient collapses with severe hypotension, bronchospasm and flushing',
    phase: 'maintenance', onset: 90, difficulty: 'advanced', procedure: 'Inguinal Hernia Repair',
    patient: { age: 44, sex: 'male', weight: 88, asa: 2 },
    objectives: [med('epinephrine'), vital('bpSys', '>', 80)],
    hints: ['Stop the suspected trigger and call for help', 'Epinephrine 10–100 mcg IV boluses, titrated', 'FiO₂ 1.0 and a rapid fluid bolus', 'Then hydrocortisone and an antihistamine'],
    escalations: [ifHypoxic(), { vital: 'bpSys', op: '<', value: 40, label: 'PEA arrest', patch: PEA_ARREST }],
  },
  {
    id: 'malignant_hyperthermia', title: 'Malignant hyperthermia',
    keywords: [/malignant hyperthermia/, /\bmh\b/, /hyperthermi/, /rising (etco2|end.?tidal)/, /hypercarbi/],
    presentation: 'EtCO₂ climbs despite increased ventilation, with tachycardia and a rising temperature',
    phase: 'maintenance', onset: 180, difficulty: 'advanced', procedure: 'ACL Reconstruction',
    patient: { age: 22, sex: 'male', weight: 75, asa: 1 },
    objectives: [med('dantrolene'), vital('temp', '<', 38.3)],
    hints: ['Stop volatile agents and succinylcholine — call for the MH kit', 'Dantrolene 2.5 mg/kg IV, repeat until EtCO₂ falls', 'Hyperventilate with 100% O₂ at high fresh-gas flow', 'Active cooling; treat hyperkalaemia'],
    escalations: [{ vital: 'temp', op: '>', value: 39.5, label: 'Hyperkalaemic VT', patch: { rhythm: 'vt', hr: 170, bpSys: 80, bpDia: 45 } }],
  },
  {
    id: 'last', title: 'Local anaesthetic systemic toxicity',
    keywords: [/local an(a)?esthetic (systemic )?toxicity/, /(bupivacaine|ropivacaine|lidocaine) toxicity/],
    rawKeywords: [/\bLAST\b/],
    presentation: 'the patient becomes agitated, seizes and the rhythm degenerates into VT',
    phase: 'awake', onset: 60, difficulty: 'advanced', procedure: 'Interscalene Block for Shoulder Arthroscopy',
    patient: { age: 36, sex: 'female', weight: 65, asa: 1 },
    objectives: [med('intralipid')],
    hints: ['Stop injecting and call for help', 'Intralipid 20% 1.5 mL/kg bolus, then infusion', 'Benzodiazepine for seizures; avoid propofol if unstable', 'ACLS with reduced epinephrine doses (≤ 1 mcg/kg)'],
    escalations: [{ vital: 'bpSys', op: '<', value: 60, label: 'Cardiovascular collapse', patch: VF_ARREST }],
  },
  {
    id: 'high_spinal', title: 'High spinal block',
    keywords: [/high spinal/, /total spinal/, /high (neuraxial )?block/],
    presentation: 'the patient becomes apnoeic, bradycardic and profoundly hypotensive',
    phase: 'awake', onset: 90, difficulty: 'advanced', procedure: 'Cesarean Section',
    patient: { age: 28, sex: 'female', weight: 78, asa: 2 },
    objectives: [action('endotracheal intubation'), med('epinephrine'), vital('bpSys', '>=', 90)],
    hints: ['Support oxygenation — bag-mask, then secure the airway', 'Epinephrine 10–100 mcg IV for brady + hypotension', 'Fluids and left uterine displacement', 'Start a vasopressor infusion'],
    escalations: [{ vital: 'spo2', op: '<', value: 75, label: 'Asystole', patch: ASYSTOLE }],
  },
  {
    id: 'tension_ptx', title: 'Tension pneumothorax',
    keywords: [/pneumothorax/, /\bptx\b/, /\btension\b/],
    presentation: 'peak airway pressures rise sharply with hypotension and falling SpO₂',
    phase: 'maintenance', onset: 120, difficulty: 'advanced', procedure: 'Esophagectomy',
    patient: { age: 55, sex: 'female', weight: 70, asa: 3 },
    objectives: [action('needle decompression')],
    hints: ['FiO₂ 1.0, hand-ventilate and listen to both sides', '14 g needle, 2nd intercostal space, mid-clavicular line', 'Follow with a chest tube', 'Do not wait for a chest X-ray if in extremis'],
    escalations: [{ vital: 'bpSys', op: '<', value: 55, label: 'PEA arrest', patch: PEA_ARREST }],
  },
  {
    id: 'hyperkalemia', title: 'Hyperkalaemia',
    keywords: [/hyperkal/, /potassium/, /peaked t/, /\bk\+/],
    presentation: 'peaked T waves appear with a falling heart rate',
    phase: 'maintenance', onset: 60, difficulty: 'advanced', procedure: 'Emergency Fasciotomy',
    patient: { age: 29, sex: 'male', weight: 82, asa: 3 },
    objectives: [med('calcium_chloride')],
    hints: ['Calcium chloride 1 g IV to stabilise the myocardium', 'Insulin 10 units with dextrose 50%', 'Sodium bicarbonate and hyperventilation', 'Stop any potassium-containing fluids'],
    escalations: [{ vital: 'hr', op: '<', value: 45, label: 'VF arrest', patch: VF_ARREST }],
  },
  {
    id: 'hemorrhage', title: 'Major haemorrhage',
    keywords: [/haemorrhag/, /hemorrhag/, /bleed/, /blood loss/, /exsanguin/, /hypovolem/, /hypovolaem/],
    presentation: 'the surgeon reports major bleeding and the patient becomes profoundly hypotensive',
    phase: 'maintenance', onset: 120, difficulty: 'advanced', procedure: 'Open Abdominal Aortic Aneurysm Repair',
    patient: { age: 68, sex: 'male', weight: 85, asa: 3 },
    objectives: [vital('bpSys', '>=', 90), vital('hr', '<=', 110), med('tranexamic')],
    hints: ['Tell the surgeon and call for help', 'Activate the massive transfusion protocol (1:1:1)', 'Tranexamic acid 1 g IV', 'Vasopressor support while volume arrives'],
    escalations: [{ vital: 'bpSys', op: '<', value: 50, label: 'PEA arrest — exsanguination', patch: PEA_ARREST }],
  },
  {
    id: 'ischemia', title: 'Intraoperative myocardial ischaemia',
    keywords: [/\bmi\b/, /myocardial/, /ischaemi/, /ischemi/, /st.?elevation/, /stemi/, /angina/, /chest pain/],
    presentation: 'ST elevation develops and the blood pressure starts to fall',
    phase: 'maintenance', onset: 120, difficulty: 'advanced', procedure: 'Carotid Endarterectomy',
    patient: { age: 71, sex: 'female', weight: 72, asa: 4 },
    objectives: [med('nitroglycerin'), vital('stSegment', '<', 2)],
    hints: ['FiO₂ 1.0 and correct hypotension / tachycardia', 'Nitroglycerin if BP allows', 'Beta-blocker if tachycardic and stable', 'Get a 12-lead and involve cardiology'],
    escalations: [{ vital: 'bpSys', op: '<', value: 75, label: 'VF arrest', patch: VF_ARREST }],
  },
  {
    id: 'laryngospasm', title: 'Laryngospasm',
    keywords: [/laryngospasm/, /stridor/],
    presentation: 'stridor develops and the patient cannot be ventilated',
    phase: 'pacu', onset: 30, difficulty: 'intermediate', procedure: 'Tonsillectomy',
    patient: { age: 32, sex: 'female', weight: 58, asa: 1 },
    objectives: [vital('spo2', '>=', 95)],
    hints: ['100% O₂ with CPAP via a tight-fitting mask', 'Jaw thrust / Larson manoeuvre', 'Deepen with propofol', 'Succinylcholine 0.1–0.5 mg/kg if refractory'],
    escalations: [ifHypoxic(), { vital: 'spo2', op: '<', value: 65, label: 'PEA arrest', patch: PEA_ARREST }],
  },
  {
    id: 'bronchospasm', title: 'Bronchospasm',
    keywords: [/bronchospasm/, /wheez/, /asthma/, /\bcopd\b/],
    presentation: 'peak pressures climb, the capnogram turns shark-fin and SpO₂ falls',
    phase: 'maintenance', onset: 60, difficulty: 'intermediate', procedure: 'Appendectomy',
    patient: { age: 34, sex: 'female', weight: 72, asa: 2 },
    objectives: [med('albuterol'), vital('spo2', '>=', 95)],
    hints: ['FiO₂ 1.0 and hand-ventilate — rule out a kinked tube', 'Deepen anaesthesia with a volatile', 'Albuterol via the circuit', 'Epinephrine 10 mcg IV if severe'],
    escalations: [ifHypoxic()],
  },
  {
    id: 'svt', title: 'Supraventricular tachycardia',
    keywords: [/\bsvt\b/, /supraventricular/, /narrow.?complex/],
    presentation: 'a regular narrow-complex tachycardia at ~185 bpm appears',
    phase: 'maintenance', onset: 60, difficulty: 'intermediate', procedure: 'Right Hemicolectomy',
    patient: { age: 49, sex: 'male', weight: 76, asa: 2 },
    objectives: [vital('hr', '<', 100)],
    hints: ['Is the patient stable? Check BP', 'Adenosine 6 mg rapid push with a flush, then 12 mg', 'Synchronised cardioversion if unstable'],
    escalations: [{ vital: 'bpSys', op: '<', value: 75, label: 'Haemodynamic collapse', patch: { bpSys: 62, bpDia: 35, hr: 205 } }],
  },
  {
    id: 'opioid_narcosis', title: 'Opioid-induced respiratory depression',
    keywords: [/opioid/, /narcosis/, /overdose/, /respiratory depression/, /respiratory arrest/, /pinpoint/],
    presentation: 'respiratory rate falls to 3 with pinpoint pupils',
    phase: 'pacu', onset: 30, difficulty: 'beginner', procedure: 'Total Knee Arthroplasty',
    patient: { age: 58, sex: 'male', weight: 92, asa: 3 },
    objectives: [med('naloxone'), vital('rr', '>=', 10), vital('spo2', '>=', 94)],
    hints: ['Stimulate the patient and support the airway', 'Bag-mask ventilate with 100% O₂', 'Naloxone 40 mcg IV, titrated', 'Watch for re-narcotisation'],
    escalations: [ifHypoxic(75)],
  },
  {
    id: 'hypoglycemia', title: 'Hypoglycaemia',
    keywords: [/hypogly/, /low (blood )?(sugar|glucose)/],
    presentation: 'the patient is sweaty, tachycardic and slow to wake',
    phase: 'emergence', onset: 120, difficulty: 'beginner', procedure: 'Below-Knee Amputation',
    patient: { age: 63, sex: 'male', weight: 84, asa: 3 },
    objectives: [med('dextrose50'), vital('glucose', '>=', 70)],
    hints: ['Check a capillary glucose', 'Dextrose 50% 25 g IV', 'Recheck in 15 minutes and start a dextrose infusion'],
    escalations: [{ vital: 'glucose', op: '<', value: 30, label: 'Hypoglycaemic seizure', patch: { seizures: true, hr: 124 } }],
  },
  {
    id: 'bradycardia', title: 'Bradycardia',
    keywords: [/bradycard/, /\bbrady\b/, /heart block/, /vagal/],
    presentation: 'the heart rate drops into the high 30s with hypotension',
    phase: 'maintenance', onset: 60, difficulty: 'beginner', procedure: 'Laparoscopic Cholecystectomy',
    patient: { age: 52, sex: 'female', weight: 70, asa: 2 },
    objectives: [vital('hr', '>=', 50), med('atropine')],
    hints: ['Ask the surgeon to stop — vagal stimulus?', 'Atropine 0.5 mg IV, repeat up to 3 mg', 'Epinephrine or pacing if refractory'],
    escalations: [{ vital: 'hr', op: '<', value: 30, label: 'Asystole', patch: ASYSTOLE }],
  },
  {
    id: 'desaturation', title: 'Desaturation',
    keywords: [/desat/, /hypox/, /low (spo2|sat|oxygen)/, /\bspo2\b/],
    presentation: 'SpO₂ drifts down into the mid-80s',
    phase: 'maintenance', onset: 60, difficulty: 'beginner', procedure: 'Laparoscopic Gastric Bypass',
    patient: { age: 46, sex: 'female', weight: 128, asa: 3 },
    objectives: [vital('spo2', '>=', 94)],
    hints: ['FiO₂ 1.0 and hand-ventilate', 'Work through DOPE: displacement, obstruction, pneumothorax, equipment', 'Suction, recruitment manoeuvre, add PEEP'],
    escalations: [ifHypoxic(), { vital: 'spo2', op: '<', value: 65, label: 'PEA arrest', patch: PEA_ARREST }],
  },
  {
    id: 'hypotension', title: 'Hypotension',
    keywords: [/hypotens/, /low (bp|blood pressure)/, /bp (drops|falls)/],
    presentation: 'the blood pressure falls to around 70/40',
    phase: 'maintenance', onset: 60, difficulty: 'beginner', procedure: 'Total Hip Arthroplasty',
    patient: { age: 68, sex: 'female', weight: 65, asa: 3 },
    objectives: [vital('bpSys', '>=', 90)],
    hints: ['Confirm the reading and check anaesthetic depth', 'Phenylephrine 50–100 mcg or ephedrine 5–10 mg IV', 'Fluid bolus 250–500 mL', 'Look for a cause: bleeding, drugs, positioning'],
    escalations: [{ vital: 'bpSys', op: '<', value: 60, label: 'Refractory hypotension', patch: { bpSys: 52, bpDia: 28, hr: 118 } }],
  },
];

export const playbook = (id: string | null | undefined) => PLAYBOOKS.find((p) => p.id === id);

export const categoryOf = (id: string): ScenarioCategory =>
  COMPLICATIONS.find((c) => c.id === id)?.category ?? 'routine';

// ─── Text understanding ─────────────────────────────────────────────────────

const PROCEDURES: [RegExp, string][] = [
  [/c-?section|caesarean|cesarean/, 'Cesarean Section'],
  [/\bhip\b/, 'Total Hip Arthroplasty'],
  [/\bknee\b|\btka\b/, 'Total Knee Arthroplasty'],
  [/\bacl\b/, 'ACL Reconstruction'],
  [/shoulder/, 'Shoulder Arthroscopy'],
  [/append/, 'Appendectomy'],
  [/cholecyst|gall ?bladder/, 'Laparoscopic Cholecystectomy'],
  [/hernia/, 'Inguinal Hernia Repair'],
  [/tonsil/, 'Tonsillectomy'],
  [/thyroid/, 'Thyroidectomy'],
  [/\bcabg\b|bypass graft|cardiac surgery/, 'Coronary Artery Bypass Graft'],
  [/gastric bypass|bariatric|sleeve/, 'Laparoscopic Gastric Bypass'],
  [/colectomy|colon|bowel/, 'Laparoscopic Colectomy'],
  [/carotid/, 'Carotid Endarterectomy'],
  [/craniotomy|brain|neurosurg/, 'Craniotomy'],
  [/spine|laminectomy|spinal fusion/, 'Lumbar Spinal Fusion'],
  [/laparotomy/, 'Exploratory Laparotomy'],
  [/mastectomy|breast/, 'Mastectomy'],
  [/aortic|aaa\b|aneurysm/, 'Open Abdominal Aortic Aneurysm Repair'],
  [/esophag|oesophag/, 'Esophagectomy'],
  [/amputation/, 'Below-Knee Amputation'],
  [/fasciotomy|crush/, 'Emergency Fasciotomy'],
  [/prostate|turp/, 'Transurethral Resection of Prostate'],
  [/hysterectomy/, 'Laparoscopic Hysterectomy'],
  [/dental|tooth|teeth/, 'Dental Extraction'],
];

const PHASE_PATTERNS: [RegExp, PhaseId][] = [
  [/after extubation|post-?extubation|in recovery|\bpacu\b|recovery room|post-?op(erative)?\b|on the ward/, 'pacu'],
  [/emergence|extubat|end of (the )?(surgery|case|operation)|waking up|wake up|reversal/, 'emergence'],
  [/before induction|pre-?induction|pre-?op|awake|under (spinal|epidural|regional|sedation)|during (the )?(block|spinal|epidural)/, 'awake'],
  [/after induction|post-?induction|intubated|ventilated|intra-?op|during (the )?(surgery|operation|case)|under general|maintenance|\bga\b/, 'maintenance'],
];

const NON_CATALOG_TRIGGERS = [
  'cefazolin', 'antibiotic', 'antibiotics', 'penicillin', 'amoxicillin', 'vancomycin', 'contrast', 'latex', 'chlorhexidine',
  'bupivacaine', 'ropivacaine', 'gelatin', 'gelofusine', 'blood', 'transfusion', 'protamine',
];

const DRUG_ALIASES: Record<string, string[]> = {
  succinylcholine: ['sux', 'suxamethonium', 'scoline'],
  epinephrine: ['adrenaline'],
  norepinephrine: ['noradrenaline'],
  albuterol: ['salbutamol'],
  tranexamic: ['txa'],
  calcium_chloride: ['calcium'],
  dextrose50: ['dextrose', 'd50'],
  nitroglycerin: ['gtn'],
  intralipid: ['lipid'],
};

function findDrug(word: string): string | null {
  const w = word.toLowerCase();
  for (const m of MEDICATIONS) {
    const first = m.name.toLowerCase().split(/[\s(]/)[0];
    if (w === m.id || w === first || (DRUG_ALIASES[m.id] ?? []).includes(w)) return m.id;
  }
  return null;
}

export interface ParsedCase {
  crisisId: string | null;
  difficulty: Difficulty | null;
  phase: PhaseId | null;
  onset: number | null;
  age: number | null;
  sex: Sex | null;
  weight: number | null;
  height: number | null;
  asa: 1 | 2 | 3 | 4 | 5 | null;
  procedure: string | null;
  allergies: string[] | null;
  triggerDrugId: string | null;
  triggerText: string | null;
}

const ROMAN: Record<string, 1 | 2 | 3 | 4 | 5> = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, '1': 1, '2': 2, '3': 3, '4': 4, '5': 5 };

export function parseCaseDescription(raw: string): ParsedCase {
  const t = ` ${raw.toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ')} `;
  const num = (re: RegExp) => {
    const m = t.match(re);
    return m ? parseFloat(m[1]) : null;
  };

  const crisis = PLAYBOOKS.find((p) => p.keywords.some((k) => k.test(t)) || p.rawKeywords?.some((k) => k.test(raw)));

  const difficulty: Difficulty | null =
    /\b(advanced|hard|difficult|complex|senior|expert|challenging)\b/.test(t) ? 'advanced'
      : /\b(intermediate|moderate|medium)\b/.test(t) ? 'intermediate'
        : /\b(beginner|easy|basic|simple|novice|junior|intro(ductory)?)\b/.test(t) ? 'beginner'
          : null;

  const phase = PHASE_PATTERNS.find(([re]) => re.test(t))?.[1] ?? null;

  let onset: number | null = null;
  const om = t.match(/(\d+(?:\.\d+)?)\s*(min(?:ute)?s?|sec(?:ond)?s?|s)\b/);
  if (om) onset = Math.round(parseFloat(om[1]) * (om[2].startsWith('m') ? 60 : 1));
  if (onset !== null && (onset < 0 || onset > 3600)) onset = null;

  const age = num(/(\d{1,3})\s*-?\s*(?:years?|yrs?|yo|y\/o|y)\b/) ?? num(/\baged?\s+(\d{1,3})\b/);
  const weight = num(/(\d{2,3}(?:\.\d+)?)\s*kg\b/);
  const height = num(/(\d{3})\s*cm\b/);

  const female = /\b(woman|female|lady|girl|mother|pregnant|parturient|she|her|mrs|ms)\b|c-?section|caesarean|cesarean|obstetric/.test(t);
  const male = /\b(man|male|gentleman|boy|he|his|mr)\b/.test(t);
  const sex: Sex | null = female ? 'female' : male ? 'male' : null;

  const asaM = t.match(/\basa\s*(?:class\s*)?(iv|v|i{1,3}|[1-5])\b/);
  const asa = asaM ? ROMAN[asaM[1]] : null;

  const procedure =
    PROCEDURES.find(([re]) => re.test(t))?.[1] ?? (/pregnan|parturient|\blabou?r\b|obstetric/.test(t) ? 'Cesarean Section' : null);

  let allergies: string[] | null = null;
  if (/\bnkda\b|no known (drug )?allerg/.test(t)) allergies = ['NKDA'];
  const am = t.match(/allerg(?:ic|y|ies)\s+to\s+([a-z0-9 ,/-]+?)(?=[.;)]| but | who | with | having | for | develops? |\s*$)/);
  if (am) {
    // Stop at the first item that reads like the rest of the sentence
    // ("…and latex, bleeding at 3 min").
    const items = am[1].split(/,|\/| or | and /).map((s) => s.trim()).filter(Boolean);
    const end = items.findIndex((s) => /\d/.test(s) || s.split(' ').length > 3 || PLAYBOOKS.some((p) => p.keywords.some((k) => k.test(` ${s} `))));
    allergies = (end === -1 ? items : items.slice(0, end)).map((s) => s.charAt(0).toUpperCase() + s.slice(1));
    if (allergies.length === 0) allergies = null;
  }

  let triggerDrugId: string | null = null;
  let triggerText: string | null = null;
  const tm = [...t.matchAll(/\b(?:after|following|post|from)\s+(?:a |an |the |giving |receiving )?(?:dose of |bolus of |some )?(?:iv )?([a-z][a-z0-9-]+)/g)];
  for (const m of tm) {
    const id = findDrug(m[1]);
    if (id) {
      triggerDrugId = id;
      break;
    }
    if (NON_CATALOG_TRIGGERS.includes(m[1])) {
      triggerText = m[1];
      break;
    }
  }

  // No named complication, but an opioid precipitant: assume narcosis.
  const crisisId = crisis?.id ?? (triggerDrugId && getMedById(triggerDrugId)?.category === 'opioid' ? 'opioid_narcosis' : null);

  return {
    crisisId,
    difficulty,
    phase,
    onset,
    age: age !== null && age > 0 && age <= 110 ? Math.round(age) : null,
    sex,
    weight: weight !== null && weight >= 20 && weight <= 300 ? weight : null,
    height: height !== null && height >= 120 && height <= 230 ? height : null,
    asa,
    procedure,
    allergies,
    triggerDrugId,
    triggerText,
  };
}

// ─── Spec ───────────────────────────────────────────────────────────────────

export interface CaseSpec {
  crisisId: string | null;
  difficulty: Difficulty;
  phase: PhaseId;
  onset: number;
  age: number;
  sex: Sex;
  weight: number;
  height: number;
  asa: 1 | 2 | 3 | 4 | 5;
  procedure: string;
  allergies: string[];
  triggerDrugId: string | null;
  triggerText: string | null;
}

export type SpecKey = keyof CaseSpec;

/** Text-derived values win over playbook defaults; manual edits win over both. */
export function resolveSpec(parsed: ParsedCase, overrides: Partial<CaseSpec>): CaseSpec {
  const crisisId = overrides.crisisId !== undefined ? overrides.crisisId : parsed.crisisId;
  const pb = playbook(crisisId);
  const pick = <K extends SpecKey>(k: K, fallback: NonNullable<CaseSpec[K]>): CaseSpec[K] => {
    const o = overrides[k];
    if (o !== undefined) return o as CaseSpec[K];
    const p = parsed[k];
    return p !== null && p !== undefined ? (p as CaseSpec[K]) : fallback;
  };

  const sex = pick('sex', pb?.patient.sex ?? 'female');
  const age = pick('age', pb?.patient.age ?? 50);
  const procedure = pick('procedure', pb?.procedure ?? 'General Surgery');
  return {
    crisisId,
    difficulty: pick('difficulty', pb?.difficulty ?? 'intermediate'),
    phase: pick('phase', pb?.phase ?? 'maintenance'),
    onset: pick('onset', pb?.onset ?? 60),
    age,
    sex,
    // The playbook's typical weight only applies to its typical patient.
    weight: pick('weight', pb && pb.patient.sex === sex ? pb.patient.weight : sex === 'female' ? 65 : 80),
    height: pick('height', sex === 'female' ? 163 : 177),
    asa: pick('asa', age >= 75 ? Math.max(3, pb?.patient.asa ?? 3) as 3 | 4 | 5 : pb?.patient.asa ?? 2),
    procedure,
    allergies: pick('allergies', ['NKDA']),
    triggerDrugId: overrides.triggerDrugId !== undefined ? overrides.triggerDrugId : parsed.triggerDrugId,
    triggerText: overrides.triggerText !== undefined ? overrides.triggerText : parsed.triggerText,
  };
}

// ─── Draft assembly ─────────────────────────────────────────────────────────

const NAMES: Record<Sex, string[]> = {
  female: ['Sarah Mitchell', 'Aisha Rahman', 'Elena Petrova', 'Grace Okafor', 'Hannah Lee', 'Maria Santos', 'Fatima Al-Sayed', 'Claire Dubois', 'Priya Nair', 'Emily Carter'],
  male: ['David Chen', 'Omar Haddad', 'James Walker', 'Luis Romero', 'Kwame Mensah', 'Daniel Novak', 'Arjun Patel', 'Michael Brennan', 'Yusuf Demir', 'Thomas Reid'],
};

const PHASE_SENTENCE: Record<PhaseId, string> = {
  awake: 'The patient is awake in the operating room.',
  maintenance: 'Anaesthesia is established — intubated and ventilated.',
  emergence: 'Surgery has finished and the patient is being woken up.',
  pacu: 'The patient has just arrived in recovery.',
};

const GOAL_SENTENCE: Record<Difficulty, string> = {
  beginner: 'Recognise the problem and start first-line treatment.',
  intermediate: 'Recognise, treat and stabilise the patient.',
  advanced: 'Lead the crisis response — the patient deteriorates further without prompt treatment.',
};

const ROMAN_OUT = ['I', 'II', 'III', 'IV', 'V'];
const pickName = (sex: Sex, seed: string) => {
  const list = NAMES[sex];
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return list[h % list.length];
};

export function buildDraft(spec: CaseSpec, seed = ''): ScenarioDraft | null {
  const pb = playbook(spec.crisisId);
  const preset = COMPLICATIONS.find((c) => c.id === spec.crisisId);
  if (!pb || !preset) return null;

  const phasePatch = STARTING_PHASES.find((p) => p.id === spec.phase)?.patch ?? {};
  const drug = spec.triggerDrugId ? getMedById(spec.triggerDrugId) : undefined;
  const trigger = drug?.name ?? spec.triggerText ?? null;
  const onset = Math.max(0, Math.round(spec.onset));
  const events: ScriptedEvent[] = [];

  if (drug) {
    events.push({
      id: crypto.randomUUID(),
      type: 'medication',
      atSeconds: Math.max(0, onset - 30),
      medId: drug.id,
      dose: suggestDose(drug, spec.weight)?.low ?? 0,
      speed: 'fast',
    });
  }

  events.push({
    id: crypto.randomUUID(),
    type: 'timed_state_change',
    atSeconds: onset,
    label: `${pb.title}${trigger ? ` after ${trigger}` : ''}`,
    statePatch: pickPatchKeys(preset.patch),
  });

  const escalations = spec.difficulty === 'advanced' ? pb.escalations : spec.difficulty === 'intermediate' ? pb.escalations.slice(0, 1) : [];
  for (const e of escalations) {
    events.push({
      id: crypto.randomUUID(),
      type: 'trigger',
      atSeconds: onset,
      conditionVital: e.vital,
      conditionOperator: e.op,
      conditionValue: e.value,
      oneShot: true,
      label: e.label,
      statePatch: pickPatchKeys(e.patch),
    });
  }

  const who = spec.age < 18 ? 'patient' : spec.sex === 'female' ? 'woman' : 'man';
  const description = [
    `${spec.age}-year-old ${who}, ${spec.weight} kg, ASA ${ROMAN_OUT[spec.asa - 1]}, for ${spec.procedure.toLowerCase()}.`,
    PHASE_SENTENCE[spec.phase],
    `At ${formatClock(onset)}${trigger ? `, shortly after ${trigger}` : ''}, ${pb.presentation}.`,
    GOAL_SENTENCE[spec.difficulty],
  ].join(' ');

  return {
    ...blankDraft(),
    name: `${pb.title} — ${spec.procedure}`,
    description,
    category: categoryOf(pb.id),
    difficulty: spec.difficulty,
    initialState: diffFromBaseline(phasePatch),
    scriptedEvents: events,
    successCriteria: { type: 'all_of', children: pb.objectives.map((o) => ({ ...o })) },
    hints: [...pb.hints],
    patientInfo: {
      name: pickName(spec.sex, seed + spec.crisisId + spec.age),
      age: spec.age,
      weight: spec.weight,
      height: spec.height,
      asa: spec.asa,
      allergies: [...spec.allergies],
      procedure: spec.procedure,
    },
  };
}

/** A random but clinically coherent case — for "Surprise me". */
export function randomSpec(): CaseSpec {
  const pb = PLAYBOOKS[Math.floor(Math.random() * PLAYBOOKS.length)];
  const levels: Difficulty[] = ['beginner', 'intermediate', 'advanced'];
  const jitter = (n: number, spread: number) => Math.max(18, Math.round(n + (Math.random() * 2 - 1) * spread));
  return resolveSpec(
    { ...parseCaseDescription(''), crisisId: pb.id },
    {
      crisisId: pb.id,
      difficulty: levels[Math.floor(Math.random() * 3)],
      age: jitter(pb.patient.age, 8),
      onset: Math.round((pb.onset + (Math.random() * 60 - 30)) / 15) * 15 || 30,
    }
  );
}

export const EXAMPLE_PROMPTS = [
  '68-year-old woman for hip replacement, anaphylaxis 2 min after rocuronium. Advanced.',
  'Laryngospasm after extubation, 30-year-old woman, 60 kg, tonsillectomy',
  'Malignant hyperthermia after sux in a 22-year-old man having ACL repair',
  'Beginner case: opioid respiratory depression in PACU after knee replacement',
  'High spinal during C-section, 28 yo, 80 kg',
];
