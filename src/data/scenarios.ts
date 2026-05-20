import { PatientState, Scenario, ActionLog } from '../types';

const baseState = (): PatientState => ({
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
});

function hasAdministered(logs: ActionLog[], drug: string): boolean {
  return logs.some(
    (l) => l.actionType === 'medication' && l.description.toLowerCase().includes(drug.toLowerCase())
  );
}

function hasAction(logs: ActionLog[], fragment: string): boolean {
  return logs.some((l) => l.description.toLowerCase().includes(fragment.toLowerCase()));
}

export const SCENARIOS: Scenario[] = [
  {
    id: 'standard_rsi',
    name: 'Standard RSI',
    category: 'routine',
    difficulty: 'beginner',
    description:
      'Routine rapid sequence intubation. Pre-oxygenate, induce with Propofol, paralyse with Succinylcholine, intubate.',
    initialState: baseState(),
    successCriteria: (state, logs) =>
      state.isIntubated &&
      hasAdministered(logs, 'Propofol') &&
      (hasAdministered(logs, 'Succinylcholine') || hasAdministered(logs, 'Rocuronium')),
    failState: (state) => state.spo2 < 85 && state.status === 'alive',
    hints: ['Pre-oxygenate first', 'Propofol 2 mg/kg IV', 'Succinylcholine 1.5 mg/kg IV', 'Intubate at 45–60 s'],
    patientInfo: { name: 'James Harlow', age: 45, weight: 80, height: 178, asa: 2, allergies: ['NKDA'], procedure: 'Laparoscopic Cholecystectomy' },
  },
  {
    id: 'propofol_hypotension',
    name: 'Propofol Hypotension',
    category: 'cardiovascular',
    difficulty: 'beginner',
    description: 'RSI dose given. BP drops precipitously from 122/76 → 68/38 within 45 s. Treat.',
    initialState: { ...baseState() },
    triggerDelay: 40,
    triggerEvent: () => ({ bpSys: 68, bpDia: 38, map: 48 }),
    successCriteria: (state) => state.bpSys > 90,
    failState: (state) => state.bpSys < 50 || state.status === 'dead',
    hints: ['Ephedrine 10 mg IV', 'Phenylephrine 100 mcg IV', 'Fluid bolus 500 mL'],
    patientInfo: { name: 'Diane Weston', age: 68, weight: 65, height: 162, asa: 3, allergies: ['NKDA'], procedure: 'Total Hip Arthroplasty' },
  },
  {
    id: 'cant_intubate_cant_ventilate',
    name: "Can't Intubate / Can't Ventilate",
    category: 'airway',
    difficulty: 'advanced',
    description: 'Induced. Grade 4 airway — laryngoscopy fails. BMV impossible. SpO2 falling.',
    initialState: { ...baseState(), spo2: 94, isApneic: true },
    successCriteria: (_s, logs) => hasAction(logs, 'surgical airway') || hasAction(logs, 'cricothyrotomy'),
    failState: (state) => state.spo2 < 70 || state.status === 'dead',
    hints: ['Call for help — CICO', 'Surgical airway / Cricothyrotomy', 'Do NOT delay'],
    patientInfo: { name: 'Robert Kim', age: 55, weight: 105, height: 170, asa: 3, allergies: ['Latex'], procedure: 'Thyroid Surgery' },
  },
  {
    id: 'laryngospasm',
    name: 'Laryngospasm',
    category: 'airway',
    difficulty: 'intermediate',
    description: 'Post-extubation. Stridor, SpO2 dropping. Glottis clamped shut.',
    initialState: {
      ...baseState(),
      isIntubated: false,
      isLaryngospasm: true,
      spo2: 92,
      rr: 20,
      hr: 105,
      peakPressure: 28,
    },
    successCriteria: (state, logs) =>
      !state.isLaryngospasm && state.spo2 > 95 &&
      (hasAdministered(logs, 'Succinylcholine') || hasAction(logs, 'jaw-thrust') || hasAction(logs, 'positive pressure')),
    failState: (state) => state.spo2 < 80,
    hints: ['CPAP with tight mask seal', 'Jaw-thrust / Larson manoeuvre', 'Succinylcholine 0.1–0.5 mg/kg if refractory'],
    patientInfo: { name: 'Mia Chen', age: 32, weight: 58, height: 165, asa: 1, allergies: ['Penicillin'], procedure: 'Tonsillectomy' },
  },
  {
    id: 'anaphylaxis',
    name: 'Anaphylaxis',
    category: 'cardiovascular',
    difficulty: 'advanced',
    description: 'Rocuronium given. Sudden collapse: BP 48/22, HR 145, bronchospasm. Life-threatening.',
    initialState: {
      ...baseState(),
      bpSys: 48, bpDia: 22, map: 31, hr: 145, spo2: 88, rr: 28,
      rhythm: 'tachycardia', isBronchospasm: true, flushing: 0.8, peakPressure: 42,
    },
    successCriteria: (state, logs) => state.bpSys > 80 && hasAdministered(logs, 'Epinephrine'),
    failState: (state) => state.bpSys < 30 || state.status === 'dead',
    hints: ['Epinephrine 10–100 mcg IV IMMEDIATELY', '1 mg Epi if arrest', 'Diphenhydramine + Hydrocortisone', 'Fluid bolus'],
    patientInfo: { name: 'Thomas Grant', age: 44, weight: 88, height: 182, asa: 2, allergies: ['Unknown'], procedure: 'Inguinal Hernia Repair' },
  },
  {
    id: 'malignant_hyperthermia',
    name: 'Malignant Hyperthermia',
    category: 'metabolic',
    difficulty: 'advanced',
    description: 'Sux given. EtCO2 climbing past 80, temperature rising, tachycardia. Rare but lethal.',
    initialState: { ...baseState(), hr: 115, etco2: 68, temp: 38.8, sweating: true },
    successCriteria: (state, logs) => hasAdministered(logs, 'Dantrolene') && state.temp < 38.3,
    failState: (state) => state.temp > 41.5 || state.isArrested,
    hints: ['Dantrolene 2.5 mg/kg IV NOW', 'Hyperventilate — increase RR', 'Stop triggering agents', 'Active cooling'],
    patientInfo: { name: 'Kevin Burke', age: 22, weight: 75, height: 180, asa: 1, allergies: ['Family Hx: MH'], procedure: 'ACL Repair' },
  },
  {
    id: 'vfib_arrest',
    name: 'Ventricular Fibrillation Arrest',
    category: 'cardiovascular',
    difficulty: 'advanced',
    description: 'ECG shows chaotic V-Fib. No pulse, no BP, no EtCO2. ACLS now.',
    initialState: {
      ...baseState(), isArrested: true, rhythm: 'vfib', bpSys: 0, bpDia: 0, map: 0, etco2: 0, hr: 0, spo2: 70,
    },
    successCriteria: (_s, logs) => hasAction(logs, 'defibrillat') && hasAdministered(logs, 'Epinephrine'),
    failState: (state) => state.status === 'dead',
    hints: ['Start CPR', 'Defibrillate 200 J biphasic', 'Epinephrine 1 mg IV q3–5 min', 'Amiodarone 300 mg if refractory'],
    patientInfo: { name: 'Samuel Ortiz', age: 62, weight: 90, height: 175, asa: 4, allergies: ['NKDA'], procedure: 'Coronary Bypass Graft' },
  },
  {
    id: 'intraop_mi',
    name: 'Intraoperative MI',
    category: 'cardiovascular',
    difficulty: 'advanced',
    description: 'ST elevation V5. BP falling. New WMA. Acute STEMI in the OR.',
    initialState: { ...baseState(), rhythm: 'st_elevation', stSegment: 4, bpSys: 88, bpDia: 52, hr: 105 },
    successCriteria: (state, logs) => state.stSegment < 2 && hasAdministered(logs, 'Nitroglycerin'),
    failState: (state) => state.isArrested || state.status === 'dead',
    hints: ['FiO2 1.0', 'Nitroglycerin infusion', 'Notify cath lab', 'Aspirin if feasible'],
    patientInfo: { name: 'Patricia Hall', age: 71, weight: 72, height: 160, asa: 4, allergies: ['Contrast'], procedure: 'Carotid Endarterectomy' },
  },
  {
    id: 'high_spinal',
    name: 'High Spinal Block',
    category: 'neuro',
    difficulty: 'advanced',
    description: 'Spinal for C-section. Sudden apnea, BP 55/28, HR 38. Total spinal anesthesia.',
    initialState: {
      ...baseState(), isApneic: true, bpSys: 55, bpDia: 28, map: 37, hr: 38, spo2: 89, rhythm: 'bradycardia',
    },
    successCriteria: (state, logs) => state.isIntubated && state.bpSys > 90 && hasAdministered(logs, 'Epinephrine'),
    failState: (state) => state.spo2 < 75 || state.status === 'dead',
    hints: ['RSI', 'Epinephrine 10–100 mcg IV', 'Fluid + left uterine displacement', 'Vasopressor infusion'],
    patientInfo: { name: 'Laura Simmons', age: 28, weight: 78, height: 163, asa: 2, allergies: ['NKDA'], procedure: 'Cesarean Section' },
  },
  {
    id: 'massive_hemorrhage',
    name: 'Massive Hemorrhage',
    category: 'cardiovascular',
    difficulty: 'advanced',
    description: 'Intraop vascular injury. BP 58/30, HR 138. Ongoing blood loss. Hemorrhagic shock.',
    initialState: { ...baseState(), bpSys: 58, bpDia: 30, map: 39, hr: 138, spo2: 91, rhythm: 'tachycardia', pallor: 0.6 },
    successCriteria: (state) => state.bpSys > 90 && state.hr < 110,
    failState: (state) => state.bpSys < 40 || state.status === 'dead',
    hints: ['Activate MTP (1:1:1)', 'Norepinephrine or Epinephrine', 'Tranexamic Acid 1 g IV', 'Large-bore access'],
    patientInfo: { name: 'Marcus Lee', age: 38, weight: 85, height: 183, asa: 2, allergies: ['NKDA'], procedure: 'Emergency Aortic Repair' },
  },
  {
    id: 'tension_pneumothorax',
    name: 'Tension Pneumothorax',
    category: 'airway',
    difficulty: 'advanced',
    description: 'Post CVC. Hypotension, SpO2 falling, tracheal deviation, absent right breath sounds, high PIP.',
    initialState: { ...baseState(), bpSys: 70, bpDia: 40, spo2: 84, rr: 22, hr: 118, peakPressure: 48, isIntubated: true, isVentilating: true, fio2: 1.0 },
    successCriteria: (_s, logs) => hasAction(logs, 'needle decompression') || hasAction(logs, 'chest tube'),
    failState: (state) => state.bpSys < 40 || state.status === 'dead',
    hints: ['14 g needle, 2nd ICS MCL', 'Then chest tube', 'Do NOT wait for CXR if in extremis'],
    patientInfo: { name: 'Cynthia Moore', age: 55, weight: 70, height: 168, asa: 3, allergies: ['NKDA'], procedure: 'Esophagectomy' },
  },
  {
    id: 'svt',
    name: 'Supraventricular Tachycardia',
    category: 'cardiovascular',
    difficulty: 'intermediate',
    description: 'HR jumps to 185 bpm. Narrow complex, regular. BP 90/55.',
    initialState: { ...baseState(), hr: 185, bpSys: 90, bpDia: 55, rhythm: 'svt' },
    successCriteria: (state, logs) =>
      state.hr < 100 && (hasAdministered(logs, 'Adenosine') || hasAction(logs, 'cardiovers')),
    failState: (state) => state.bpSys < 60 || state.isArrested,
    hints: ['Adenosine 6 mg RAPID push + 20 mL flush', '12 mg if refractory', 'If unstable → cardiovert 50–100 J'],
    patientInfo: { name: 'Henry Zhang', age: 49, weight: 76, height: 174, asa: 2, allergies: ['NKDA'], procedure: 'Right Hemicolectomy' },
  },
  {
    id: 'delayed_emergence',
    name: 'Delayed Emergence',
    category: 'neuro',
    difficulty: 'intermediate',
    description: 'Surgery ended 30 min ago. BIS 28. Patient not waking. Residual paralysis vs narcosis?',
    initialState: { ...baseState(), bis: 28, rr: 4, tof: 1, isIntubated: true, isVentilating: true, fio2: 0.4, pupilSize: 2 },
    successCriteria: (state) => state.bis > 70 && state.tof === 4 && state.rr > 10,
    failState: (state) => state.spo2 < 88 && !state.isIntubated,
    hints: ['Check TOF → Sugammadex if <4/4', 'Check pupils → pinpoint suggests opioid → Naloxone', 'Rule out hypoglycemia / hypothermia'],
    patientInfo: { name: 'Dorothy Evans', age: 79, weight: 60, height: 156, asa: 3, allergies: ['Morphine'], procedure: 'Fem-Pop Bypass' },
  },
  {
    id: 'last',
    name: 'Local Anesthetic Systemic Toxicity',
    category: 'neuro',
    difficulty: 'advanced',
    description: 'Epidural test dose intravascular. Seizing. V-Tach. Lipid rescue needed.',
    initialState: { ...baseState(), seizures: true, rhythm: 'vt', hr: 165, bpSys: 75, bpDia: 40 },
    successCriteria: (state, logs) => !state.seizures && hasAdministered(logs, 'Intralipid'),
    failState: (state) => state.isArrested || state.status === 'dead',
    hints: ['Intralipid 20% — 1.5 mL/kg bolus NOW', 'Infusion 0.25 mL/kg/min', 'Benzodiazepine for seizures', 'Avoid propofol in cardiac toxicity'],
    patientInfo: { name: 'Angela White', age: 36, weight: 65, height: 166, asa: 1, allergies: ['NKDA'], procedure: 'Thoracic Epidural' },
  },
  {
    id: 'hyperkalemia',
    name: 'Succinylcholine-Induced Hyperkalemia',
    category: 'metabolic',
    difficulty: 'advanced',
    description: 'Sux in crush injury. Peaked T-waves, then sine wave. Cardiac arrest imminent.',
    initialState: { ...baseState(), rhythm: 'peaked_t', hr: 52, bpSys: 88, bpDia: 50 },
    successCriteria: (_s, logs) => hasAdministered(logs, 'Calcium Chloride'),
    failState: (state) => state.isArrested,
    hints: ['Calcium Chloride 1 g IV', 'Sodium Bicarbonate', 'Insulin + D50', 'Hyperventilate'],
    patientInfo: { name: 'Brian Torres', age: 29, weight: 82, height: 179, asa: 3, allergies: ['NKDA'], procedure: 'Emergency Fasciotomy' },
  },
  {
    id: 'smooth_emergence',
    name: 'Smooth Emergence',
    category: 'routine',
    difficulty: 'beginner',
    description: 'Surgery complete. Off volatile, reverse paralytic, emerge, extubate safely.',
    initialState: { ...baseState(), bis: 45, tof: 2, isIntubated: true, isParalyzed: true, isVentilating: true, rr: 6, fio2: 0.4 },
    successCriteria: (state, logs) =>
      !state.isIntubated && state.bis > 80 && state.tof === 4 &&
      (hasAdministered(logs, 'Sugammadex') || hasAdministered(logs, 'Neostigmine')),
    failState: (state) => state.spo2 < 90 && !state.isIntubated,
    hints: ['Confirm TOF 4/4', 'Sugammadex 2–4 mg/kg', 'BIS > 80 before extubation', 'Airway kit ready'],
    patientInfo: { name: 'Frank Nguyen', age: 52, weight: 84, height: 176, asa: 2, allergies: ['NKDA'], procedure: 'Laparoscopic Colon Resection' },
  },

  // ─────────────── NEW SCENARIOS ───────────────
  {
    id: 'bronchospasm',
    name: 'Intraoperative Bronchospasm',
    category: 'airway',
    difficulty: 'intermediate',
    description: 'Post-intubation: wheezing, rising peak pressures, SpO2 dropping, shark-fin capnogram.',
    initialState: {
      ...baseState(), isIntubated: true, isVentilating: true, isBronchospasm: true,
      spo2: 90, peakPressure: 45, etco2: 52, hr: 118, rr: 16, fio2: 1.0,
    },
    successCriteria: (state, logs) =>
      !state.isBronchospasm && state.spo2 > 95 &&
      (hasAdministered(logs, 'Albuterol') || hasAdministered(logs, 'Epinephrine')),
    failState: (state) => state.spo2 < 75 || state.isArrested,
    hints: ['Deepen anesthesia (Sevoflurane)', 'Albuterol MDI / nebulized', 'Epinephrine 10 mcg IV if severe', 'Hydrocortisone 100 mg'],
    patientInfo: { name: 'Olivia Park', age: 34, weight: 72, height: 167, asa: 2, allergies: ['Sulfa'], procedure: 'Appendectomy' },
  },
  {
    id: 'opioid_od',
    name: 'Opioid-Induced Apnea (PACU)',
    category: 'neuro',
    difficulty: 'beginner',
    description: 'PACU patient. RR 3, SpO2 82, pinpoint pupils. Overshoot of intraoperative opioids.',
    initialState: { ...baseState(), rr: 3, spo2: 82, bis: 52, pupilSize: 2, isApneic: false },
    successCriteria: (state, logs) =>
      state.rr > 10 && state.spo2 > 94 && hasAdministered(logs, 'Naloxone'),
    failState: (state) => state.spo2 < 70 || state.isArrested,
    hints: ['BMV immediately', 'Naloxone 0.04 mg titrated', 'Avoid overshoot → withdrawal / pain'],
    patientInfo: { name: 'Raj Malhotra', age: 58, weight: 92, height: 172, asa: 3, allergies: ['NKDA'], procedure: 'Total Knee Arthroplasty' },
  },
  {
    id: 'pulmonary_embolism',
    name: 'Pulmonary Embolism',
    category: 'cardiovascular',
    difficulty: 'advanced',
    description: 'Sudden drop in EtCO2 from 38 → 18, SpO2 falling, hypotensive, tachycardic. Suspect PE.',
    initialState: {
      ...baseState(), isIntubated: true, isVentilating: true, fio2: 1.0,
      etco2: 18, spo2: 87, hr: 135, bpSys: 82, bpDia: 48, rhythm: 'tachycardia',
    },
    successCriteria: (state, logs) =>
      state.bpSys > 90 && (hasAdministered(logs, 'Heparin') || hasAdministered(logs, 'Norepinephrine')),
    failState: (state) => state.isArrested,
    hints: ['100% FiO2', 'Norepinephrine for RV support', 'Heparin bolus 80 U/kg', 'TEE/CT to confirm'],
    patientInfo: { name: 'Helen Park', age: 66, weight: 88, height: 160, asa: 4, allergies: ['NKDA'], procedure: 'Hip Fracture ORIF' },
  },
  {
    id: 'air_embolism',
    name: 'Venous Air Embolism',
    category: 'cardiovascular',
    difficulty: 'advanced',
    description: 'Sitting craniotomy. Sudden EtCO2 plunge, mill-wheel murmur, hypoxia. VAE.',
    initialState: {
      ...baseState(), isIntubated: true, isVentilating: true, fio2: 1.0,
      etco2: 14, spo2: 83, hr: 142, bpSys: 75, bpDia: 40, rhythm: 'tachycardia',
    },
    successCriteria: (state, logs) =>
      state.bpSys > 90 &&
      (hasAction(logs, 'left lateral') || hasAction(logs, 'trendelenburg') || hasAdministered(logs, 'Epinephrine')),
    failState: (state) => state.isArrested || state.spo2 < 70,
    hints: ['Flood surgical field with saline', 'Left lateral decubitus + Trendelenburg', 'Aspirate CVC', 'Vasopressors'],
    patientInfo: { name: 'Victor Alvarez', age: 51, weight: 80, height: 178, asa: 3, allergies: ['NKDA'], procedure: 'Posterior Fossa Craniotomy' },
  },
  {
    id: 'hypoglycemia',
    name: 'Intraoperative Hypoglycemia',
    category: 'metabolic',
    difficulty: 'beginner',
    description: 'Diabetic on insulin infusion. Unexplained tachycardia, sweating, HR 128. POC glucose 42.',
    initialState: { ...baseState(), hr: 128, bpSys: 145, bpDia: 88, sweating: true, glucose: 42, rhythm: 'tachycardia' },
    successCriteria: (state, logs) => state.glucose > 90 && hasAdministered(logs, 'Dextrose'),
    failState: (state) => state.seizures || state.glucose < 25,
    hints: ['D50 25 g IV', 'Recheck glucose q15 min', 'Consider glucagon if no IV'],
    patientInfo: { name: 'Agnes Holt', age: 74, weight: 67, height: 158, asa: 3, allergies: ['NKDA'], procedure: 'Cataract Surgery' },
  },
  {
    id: 'residual_nmb',
    name: 'Residual Neuromuscular Block',
    category: 'neuro',
    difficulty: 'intermediate',
    description: 'Extubated but agitated, weak head-lift, desaturating. TOF 1/4. Missed reversal.',
    initialState: { ...baseState(), tof: 1, rr: 8, spo2: 89, bis: 85 },
    successCriteria: (state, logs) =>
      state.tof === 4 && state.spo2 > 95 &&
      (hasAdministered(logs, 'Sugammadex') || hasAdministered(logs, 'Neostigmine')),
    failState: (state) => state.spo2 < 75 || state.isArrested,
    hints: ['BMV while preparing reversal', 'Sugammadex 4 mg/kg for deep block', 'Or Neostigmine + Glyco'],
    patientInfo: { name: 'Chris Webb', age: 41, weight: 90, height: 186, asa: 2, allergies: ['NKDA'], procedure: 'Shoulder Arthroscopy' },
  },
  {
    id: 'bradycardia_arrest',
    name: 'Vagal Bradycardia → Asystole',
    category: 'cardiovascular',
    difficulty: 'intermediate',
    description: 'Peritoneal traction. HR 34 → asystole. Reverse the vagal stimulus and give atropine.',
    initialState: { ...baseState(), hr: 34, bpSys: 78, bpDia: 44, rhythm: 'bradycardia' },
    triggerDelay: 20,
    triggerEvent: () => ({ rhythm: 'asystole', hr: 0, bpSys: 0, bpDia: 0, isArrested: true }),
    successCriteria: (state, logs) =>
      !state.isArrested && state.hr > 60 &&
      (hasAdministered(logs, 'Atropine') || hasAdministered(logs, 'Epinephrine')),
    failState: (state) => state.status === 'dead',
    hints: ['Stop surgical stimulus', 'Atropine 1 mg IV', 'Epinephrine if refractory', 'CPR if pulseless'],
    patientInfo: { name: 'Eleanor James', age: 47, weight: 70, height: 164, asa: 2, allergies: ['NKDA'], procedure: 'Laparoscopic Hernia' },
  },
  {
    id: 'afib_rvr',
    name: 'New-Onset AFib with RVR',
    category: 'cardiovascular',
    difficulty: 'intermediate',
    description: 'Mid-case: irregularly irregular at 145. BP 95/60. No P-waves.',
    initialState: { ...baseState(), hr: 145, rhythm: 'afib', bpSys: 95, bpDia: 60 },
    successCriteria: (state, logs) =>
      state.hr < 110 && (hasAdministered(logs, 'Esmolol') || hasAdministered(logs, 'Amiodarone') || hasAction(logs, 'cardiovers')),
    failState: (state) => state.bpSys < 60 || state.isArrested,
    hints: ['Rate control: Esmolol / Amiodarone', 'Cardiovert 120–200 J if unstable', 'Check Mg, K'],
    patientInfo: { name: 'Gregory Lawson', age: 68, weight: 95, height: 180, asa: 3, allergies: ['NKDA'], procedure: 'Radical Prostatectomy' },
  },
  {
    id: 'awareness',
    name: 'Awareness Under Anesthesia',
    category: 'neuro',
    difficulty: 'intermediate',
    description: 'Paralyzed, BIS 85, HR/BP rising. Patient likely aware. Deepen immediately.',
    initialState: {
      ...baseState(), isIntubated: true, isVentilating: true, isParalyzed: true, tof: 0,
      bis: 85, hr: 128, bpSys: 168, bpDia: 98, rhythm: 'tachycardia', sweating: true,
    },
    successCriteria: (state) => state.bis < 55 && state.hr < 100,
    failState: () => false,
    hints: ['Immediately deepen: Propofol bolus + volatile', 'Opioid for nociception', 'Target BIS 40–60'],
    patientInfo: { name: 'Sasha Ivanov', age: 29, weight: 68, height: 170, asa: 1, allergies: ['NKDA'], procedure: 'Exploratory Laparotomy' },
  },
  {
    id: 'torsades',
    name: 'Torsades de Pointes',
    category: 'cardiovascular',
    difficulty: 'advanced',
    description: 'Prolonged QT on ECG. Polymorphic VT on monitor. BP falling.',
    initialState: { ...baseState(), rhythm: 'vt', hr: 175, bpSys: 68, bpDia: 40 },
    successCriteria: (state, logs) =>
      state.rhythm === 'nsr' && hasAdministered(logs, 'Magnesium'),
    failState: (state) => state.isArrested,
    hints: ['Magnesium 2 g IV', 'Correct K / Mg', 'Unsynchronized cardiovert if pulseless', 'Overdrive pacing'],
    patientInfo: { name: 'Theresa Gomez', age: 57, weight: 62, height: 161, asa: 3, allergies: ['NKDA'], procedure: 'TURBT' },
  },
  {
    id: 'neurogenic_shock',
    name: 'Neurogenic Shock (T6 Injury)',
    category: 'cardiovascular',
    difficulty: 'advanced',
    description: 'Trauma patient with T6 spinal cord injury. BP 72/42, HR 48, SVR 450. Warm shock.',
    initialState: {
      ...baseState(),
      bpSys: 72, bpDia: 42, map: 52, hr: 48,
      svr: 450, co: 2.8, rhythm: 'bradycardia', flushing: 0.4,
    },
    successCriteria: (state) => state.bpSys > 95 && state.hr > 60,
    failState: (state) => state.bpSys < 50 || state.status === 'dead',
    hints: ['Vasopressors (Norepinephrine or Phenylephrine)', 'Atropine or Pacing for bradycardia', 'Fluid resuscitation'],
    patientInfo: { name: 'Lucas Miller', age: 24, weight: 82, height: 185, asa: 3, allergies: ['NKDA'], procedure: 'Emergency Spinal Stabilization' },
  },
  {
    id: 'cushings_triad',
    name: "TBI & Cushing's Triad",
    category: 'neuro',
    difficulty: 'advanced',
    description: 'Post-trauma intracranial hemorrhage. ICP 35, BP 195/105, HR 42. Brain herniation imminent.',
    initialState: {
      ...baseState(),
      icp: 35, bpSys: 195, bpDia: 105, hr: 42,
      rhythm: 'bradycardia', isApneic: true, pupilSize: 6,
    },
    successCriteria: (state) => state.icp < 20,
    failState: (state) => state.status === 'dead' || state.isArrested,
    hints: ['Mannitol or Hypertonic Saline', 'Hyperventilate (EtCO2 30-35)', 'Head up 30 degrees', 'Neurosurgical decompression'],
    patientInfo: { name: 'Elena Rossi', age: 39, weight: 65, height: 168, asa: 4, allergies: ['NKDA'], procedure: 'Emergency Craniotomy' },
  },
  {
    id: 'septic_shock',
    name: 'Septic Shock (Source: Bowel)',
    category: 'cardiovascular',
    difficulty: 'advanced',
    description: 'Perforated bowel. Low SVR shock: BP 78/40, HR 125, CO 8.2, SVR 550. Hyperdynamic but hypotensive.',
    initialState: {
      ...baseState(),
      bpSys: 78, bpDia: 40, hr: 125, rhythm: 'tachycardia',
      svr: 550, co: 8.2, temp: 38.8, flushing: 0.6,
    },
    successCriteria: (state) => state.bpSys > 90 && state.map > 65,
    failState: (state) => state.bpSys < 50,
    hints: ['Vasopressors (Norepinephrine)', 'Fluid bolus', 'Antibiotics', 'Source control'],
    patientInfo: { name: 'Arthur Reed', age: 72, weight: 78, height: 175, asa: 3, allergies: ['Penicillin'], procedure: 'Exploratory Laparotomy' },
  },
];
{
    id: 'pheo_crisis',
    name: 'Phaeochromocytoma Hypertensive Crisis',
    category: 'cardiovascular',
    difficulty: 'advanced',
    description:
      'Adrenal tumour manipulation. Sudden BP surge: 240/130, HR 165, severe headache and sweating. ' +
      'Catecholamine storm. α-blockade required — do NOT give β-blocker alone.',
    initialState: {
      ...baseState(),
      bpSys: 242, bpDia: 132, hr: 168, rhythm: 'tachycardia',
      sweating: true, stSegment: 2,
    },
    triggerDelay: 30,
    triggerEvent: () => ({ rhythm: 'vfib', isArrested: true, bpSys: 0, hr: 0 }),
    successCriteria: (state, logs) =>
      state.bpSys < 160 &&
      hasAny(logs, 'Phentolamine', 'Nitroprusside', 'Nicardipine', 'Magnesium'),
    failState: (state) => state.isArrested || state.stSegment > 4,
    hints: [
      'Alert surgeon — stop tumour manipulation immediately',
      'Phentolamine 1–5 mg IV bolus (α-blocker of choice for acute crisis)',
      'Sodium Nitroprusside infusion 0.5–10 mcg/kg/min for sustained control',
      'Nicardipine infusion 5–15 mg/h (calcium channel blocker — no reflex tachycardia)',
      'Magnesium Sulfate 40–60 mg/kg IV inhibits catecholamine release',
      'NEVER give β-blocker without prior α-blockade — precipitates hypertensive crisis',
    ],
    patientInfo: {
      name: 'Nina Petrov', age: 42, weight: 68, height: 163, asa: 4,
      allergies: ['NKDA'], procedure: 'Laparoscopic Right Adrenalectomy (Phaeochromocytoma)',
    },
  },
 
  {
    id: 'acute_rv_failure',
    name: 'Acute Right Ventricular Failure (Pulmonary HTN)',
    category: 'cardiovascular',
    difficulty: 'advanced',
    description:
      'Known pulmonary hypertension. Post-induction BP drop, CVP 24, distended neck veins, ' +
      'RV dilation on TOE. Acute RV failure from increased pulmonary afterload.',
    initialState: {
      ...baseState(),
      bpSys: 68, bpDia: 40, hr: 118, cvp: 24, co: 1.8,
      rhythm: 'tachycardia', spo2: 84, fio2: 1.0, isIntubated: true, isVentilating: true,
    },
    successCriteria: (state, logs) =>
      state.bpSys > 90 &&
      hasAny(logs, 'Inhaled nitric oxide', 'Epinephrine', 'Milrinone', 'Sildenafil'),
    failState: (state) => state.isArrested || state.bpSys < 40,
    hints: [
      'Avoid hypoxia, hypercarbia, acidosis, hypothermia — all worsen pulmonary vascular resistance',
      'Inhaled Nitric Oxide 20–40 ppm selectively vasodilates pulmonary vasculature',
      'Epinephrine 0.05–0.3 mcg/kg/min: supports RV contractility + maintains MAP',
      'Milrinone 0.375–0.75 mcg/kg/min: inodilator — reduces RV afterload + augments function',
      'Avoid excessive PEEP — worsens RV afterload',
      'Call for ECMO or IABP if no response to medical management',
    ],
    patientInfo: {
      name: 'Fatima Al-Amri', age: 47, weight: 62, height: 158, asa: 4,
      allergies: ['NKDA'], procedure: 'Cardiac Surgery (Mitral Valve Repair)',
    },
  },
 
  {
    id: 'hemolytic_transfusion',
    name: 'Acute Haemolytic Transfusion Reaction',
    category: 'cardiovascular',
    difficulty: 'advanced',
    description:
      'Unit 2 of PRBCs infusing. BP 70/40, fever 38.8°C, haemoglobinuria (dark urine), ' +
      'flank pain. ABO incompatibility — stop transfusion immediately.',
    initialState: {
      ...baseState(),
      bpSys: 70, bpDia: 40, hr: 128, temp: 38.8,
      rhythm: 'tachycardia', flushing: 0.4,
    },
    successCriteria: (state, logs) =>
      state.bpSys > 90 &&
      hasAction(logs, 'stop transfusion') &&
      hasAny(logs, 'Furosemide', 'fluid bolus', 'hydration'),
    failState: (state) => state.status === 'dead' || state.bpSys < 40,
    hints: [
      'STOP the transfusion immediately — disconnect and keep IV access open',
      'Return blood bag + fresh patient sample to blood bank',
      'Aggressive IV fluids to maintain urine output >1 mL/kg/h (prevent AKI)',
      'Furosemide 20–40 mg IV if oliguric after fluid resuscitation',
      'Vasopressors (Norepinephrine) for refractory hypotension',
      'Monitor for DIC: check coagulation, fibrinogen, D-dimer',
    ],
    patientInfo: {
      name: 'Carlos Mendes', age: 60, weight: 80, height: 174, asa: 3,
      allergies: ['NKDA'], procedure: 'Total Knee Replacement',
    },
  },
 
  // ══════════════════════════════════════════════════════════
  //  NEURO
  // ══════════════════════════════════════════════════════════
 
  {
    id: 'high_spinal',
    name: 'Total Spinal / High Spinal Block',
    category: 'neuro',
    difficulty: 'advanced',
    description:
      'Spinal for C-section. Sudden apnea, BP 50/28, HR 36, loss of consciousness. ' +
      'Hyperbaric local anaesthetic has ascended to C1–C2.',
    initialState: {
      ...baseState(),
      isApneic: true, bpSys: 50, bpDia: 28, map: 35,
      hr: 36, spo2: 86, rhythm: 'bradycardia',
    },
    triggerDelay: 20,
    triggerEvent: () => ({ isArrested: true, rhythm: 'asystole', bpSys: 0, hr: 0 }),
    successCriteria: (state, logs) =>
      state.isIntubated && state.bpSys > 90 && hasAdministered(logs, 'Epinephrine'),
    failState: (state) => state.spo2 < 70 || state.status === 'dead',
    hints: [
      'Immediate BMV with 100% O2 — apnea is from phrenic nerve block (C3–C5)',
      'RSI immediately — cardiac arrest imminent',
      'Left uterine displacement (patient is pregnant) until delivery',
      'Epinephrine 10–100 mcg IV boluses; infusion if needed',
      'Atropine 1 mg IV for profound bradycardia',
      'If arrest: high-dose epinephrine + perimortem caesarean section within 5 min',
    ],
    patientInfo: {
      name: 'Laura Simmons', age: 28, weight: 78, height: 163, asa: 2,
      allergies: ['NKDA'], procedure: 'Caesarean Section',
    },
  },
 
  {
    id: 'last',
    name: 'Local Anaesthetic Systemic Toxicity (LAST)',
    category: 'neuro',
    difficulty: 'advanced',
    description:
      'Epidural test dose intravascular. Immediate seizures, then V-Tach. ' +
      'High lipid solubility of bupivacaine → cardiac toxicity. Lipid rescue needed.',
    initialState: {
      ...baseState(),
      seizures: true, rhythm: 'vt', hr: 168, bpSys: 72, bpDia: 40,
    },
    triggerDelay: 25,
    triggerEvent: () => ({ rhythm: 'vfib', isArrested: true, bpSys: 0, hr: 0, seizures: false }),
    successCriteria: (state, logs) =>
      !state.seizures && hasAdministered(logs, 'Intralipid'),
    failState: (state) => state.isArrested && state.status === 'dead',
    hints: [
      'Intralipid 20% — 1.5 mL/kg IV bolus IMMEDIATELY (acts as "lipid sink")',
      'Infusion: 0.25 mL/kg/min, double to 0.5 if haemodynamics deteriorate',
      'Max cumulative dose: 12 mL/kg',
      'Midazolam 2–4 mg IV for seizure control (benzodiazepine preferred over propofol)',
      'AVOID Propofol in cardiac LAST — propofol infusion syndrome risk',
      'Notify nearest ECMO centre — refractory cardiac LAST may require VA-ECMO',
      'Do not declare futility early — lipid rescue can resuscitate after 20+ min of CPR',
    ],
    patientInfo: {
      name: 'Angela White', age: 36, weight: 65, height: 166, asa: 1,
      allergies: ['NKDA'], procedure: 'Thoracic Epidural Placement',
    },
  },
 
  {
    id: 'delayed_emergence',
    name: 'Delayed Emergence',
    category: 'neuro',
    difficulty: 'intermediate',
    description:
      'Surgery ended 35 min ago. BIS 24, pinpoint pupils, RR 3, TOF 1/4. ' +
      'Patient not waking. Differential: residual opioid, NMB, volatile, metabolic.',
    initialState: {
      ...baseState(),
      bis: 24, rr: 3, tof: 1, isIntubated: true,
      isVentilating: true, fio2: 0.4, pupilSize: 1.8,
    },
    successCriteria: (state) => state.bis > 70 && state.tof === 4 && state.rr > 10,
    failState: (state) => state.spo2 < 85 && !state.isIntubated,
    hints: [
      'Check TOF — if <4/4: Sugammadex 2–4 mg/kg IV',
      'Pinpoint pupils + RR <8 → opioid excess: Naloxone 0.04 mg titrated q2 min',
      'Check glucose (hypoglycemia), temperature (hypothermia <35°C slows emergence)',
      'Review total volatile dose: high MAC-hours → prolonged emergence; increase minute ventilation',
      'Check sodium if long urological procedure — hyponatraemia causes confusion',
      'CT head if no cause found and concerned about intracranial event',
    ],
    patientInfo: {
      name: 'Dorothy Evans', age: 79, weight: 60, height: 156, asa: 3,
      allergies: ['Morphine'], procedure: 'Femoral–Popliteal Bypass',
    },
  },
 
  {
    id: 'awareness',
    name: 'Intraoperative Awareness',
    category: 'neuro',
    difficulty: 'intermediate',
    description:
      'Paralysed patient. BIS 88, HR 135, BP 172/98, diaphoresis. ' +
      'Classic signs of awareness under anaesthesia — act immediately.',
    initialState: {
      ...baseState(),
      isIntubated: true, isVentilating: true, isParalyzed: true, tof: 0,
      bis: 88, hr: 135, bpSys: 172, bpDia: 98,
      rhythm: 'tachycardia', sweating: true,
    },
    successCriteria: (state) => state.bis < 55 && state.hr < 100,
    failState: () => false,
    hints: [
      'Deepen IMMEDIATELY: Propofol 50–100 mg IV bolus + increase volatile to ≥1 MAC',
      'Midazolam 2 mg IV — amnesic; prevents explicit recall even if awareness already occurred',
      'Opioid for nociception: Fentanyl 50–100 mcg IV',
      'Investigate cause: vaporiser empty? TIVA pump failure? Circuit disconnect?',
      'BIS target: 40–60 intraoperatively; TOF 0 does NOT equal anaesthesia depth',
      'Post-op: disclose to patient, refer for psychological support, document fully',
    ],
    patientInfo: {
      name: 'Sasha Ivanov', age: 29, weight: 68, height: 170, asa: 1,
      allergies: ['NKDA'], procedure: 'Exploratory Laparotomy',
    },
  },
 
  {
    id: 'cushings_triad',
    name: "TBI with Cushing's Triad",
    category: 'neuro',
    difficulty: 'advanced',
    description:
      'Post-trauma intracranial haemorrhage. ICP 38, BP 205/110, HR 38 — ' +
      'Cushing's reflex. Uncal herniation imminent. Minutes to act.',
    initialState: {
      ...baseState(),
      icp: 38, bpSys: 205, bpDia: 110, hr: 38,
      rhythm: 'bradycardia', isApneic: true, pupilSize: 7,
      isAutoregulationBroken: true,
    },
    successCriteria: (state) => state.icp < 20,
    failState: (state) => state.status === 'dead' || state.isArrested,
    hints: [
      'Intubate immediately if not already — avoid hypoxia and hypercarbia',
      'Head-of-bed 30°, neutral head position (optimise venous drainage)',
      'Hyperventilate: target EtCO2 30–35 mmHg (temporising — reduce if sustained)',
      'Mannitol 0.5–1 g/kg IV over 20 min  OR  3% NaCl 2–3 mL/kg',
      'MAP target ≥80 for CPP ≥60 — avoid hypotension despite high BP',
      'Neurosurgical decompression — call urgently; this is a neurosurgical emergency',
      'Dexamethasone only if vasogenic oedema (tumour) — NOT for traumatic ICP',
    ],
    patientInfo: {
      name: 'Elena Rossi', age: 39, weight: 65, height: 168, asa: 4,
      allergies: ['NKDA'], procedure: 'Emergency Decompressive Craniotomy',
    },
  },
 
  {
    id: 'opioid_od',
    name: 'Postoperative Opioid-Induced Respiratory Depression',
    category: 'neuro',
    difficulty: 'beginner',
    description:
      'PACU: RR 3, SpO2 79, pinpoint pupils, unarousable. ' +
      'Excess intraoperative morphine + residual volatile. Naloxone and support.',
    initialState: {
      ...baseState(),
      rr: 3, spo2: 79, bis: 48, pupilSize: 1.5, isApneic: false,
    },
    successCriteria: (state, logs) =>
      state.rr > 10 && state.spo2 > 94 && hasAdministered(logs, 'Naloxone'),
    failState: (state) => state.spo2 < 65 || state.isArrested,
    hints: [
      'BMV immediately — support ventilation while preparing Naloxone',
      'Naloxone 0.04 mg IV every 2 min until RR >12 (titrate to avoid withdrawal)',
      'Overshoot with Naloxone → acute pain, agitation, pulmonary oedema, tachycardia',
      'Half-life of naloxone (30–90 min) < most opioids — monitor for re-narcotisation',
      'Naloxone infusion: two-thirds of reversal dose per hour',
    ],
    patientInfo: {
      name: 'Raj Malhotra', age: 58, weight: 92, height: 172, asa: 3,
      allergies: ['NKDA'], procedure: 'Total Knee Arthroplasty',
    },
  },
 
  {
    id: 'residual_nmb',
    name: 'Residual Neuromuscular Block (PACU)',
    category: 'neuro',
    difficulty: 'intermediate',
    description:
      'Extubated in theatre. Now agitated, paradoxical breathing, TOF 1/4, SpO2 86. ' +
      'Critical airway obstruction from residual NMB.',
    initialState: {
      ...baseState(),
      tof: 1, rr: 8, spo2: 86, bis: 88, hr: 118,
    },
    successCriteria: (state, logs) =>
      state.tof === 4 && state.spo2 > 95 &&
      hasAny(logs, 'Sugammadex', 'Neostigmine'),
    failState: (state) => state.spo2 < 72 || state.isArrested,
    hints: [
      'BMV immediately + jaw thrust while preparing reversal',
      'Sugammadex 4 mg/kg IV for deep block (TOF 1–2/4)',
      'Sugammadex 16 mg/kg for immediate full reversal of rocuronium (if very deep)',
      'Neostigmine 0.07 mg/kg + Glycopyrrolate 0.014 mg/kg only if TOF ≥2',
      'Re-intubate if unable to maintain SpO2 >90 with BMV',
    ],
    patientInfo: {
      name: 'Chris Webb', age: 41, weight: 90, height: 186, asa: 2,
      allergies: ['NKDA'], procedure: 'Shoulder Arthroscopy',
    },
  },
 
  // ══════════════════════════════════════════════════════════
  //  METABOLIC
  // ══════════════════════════════════════════════════════════
 
  {
    id: 'malignant_hyperthermia',
    name: 'Malignant Hyperthermia',
    category: 'metabolic',
    difficulty: 'advanced',
    description:
      'Succinylcholine + Sevoflurane used. EtCO2 rising past 90 mmHg, temperature climbing, ' +
      'masseter spasm, diffuse rigidity, HR 138. Classic MH crisis.',
    initialState: {
      ...baseState(),
      hr: 118, etco2: 78, temp: 39.2, sweating: true, fasciculations: true,
    },
    triggerDelay: 30,
    triggerEvent: () => ({
      temp: 40.8, etco2: 105, hr: 155, rhythm: 'vt', bpSys: 80,
    }),
    successCriteria: (state, logs) =>
      hasAdministered(logs, 'Dantrolene') && state.temp < 38.5,
    failState: (state) => state.temp > 42.0 || state.isArrested,
    hints: [
      'DANTROLENE 2.5 mg/kg IV IMMEDIATELY — repeat every 5 min until EtCO2/temp fall (max 10 mg/kg)',
      'STOP all triggering agents: Succinylcholine, all volatile anaesthetics',
      'Switch to total IV anaesthesia (Propofol + opioid)',
      'Hyperventilate: increase RR/MV to flush CO2 (target EtCO2 <38)',
      'Active cooling: ice packs to neck/axillae/groin, cool IV fluids (not dantrolene bag)',
      'Sodium Bicarbonate 1–2 mEq/kg if pH <7.2',
      'Monitor K⁺: hyperkalaemia from rhabdomyolysis is common',
      'Call MH hotline: 1-800-MH-HYPER; continue dantrolene 1 mg/kg q6h for 24 h',
    ],
    patientInfo: {
      name: 'Kevin Burke', age: 22, weight: 75, height: 180, asa: 1,
      allergies: ['Family Hx: Malignant Hyperthermia'], procedure: 'ACL Repair',
    },
  },
 
  {
    id: 'hyperkalemia',
    name: 'Succinylcholine-Induced Hyperkalaemia → Arrest',
    category: 'metabolic',
    difficulty: 'advanced',
    description:
      'Succinylcholine given in crush injury. Peaked T-waves → wide QRS → sine wave pattern. ' +
      'Cardiac arrest imminent from K⁺ >8 mEq/L.',
    initialState: {
      ...baseState(),
      rhythm: 'peaked_t', hr: 48, bpSys: 84, bpDia: 50,
    },
    triggerDelay: 25,
    triggerEvent: () => ({
      rhythm: 'sine_wave', hr: 28, bpSys: 50, bpDia: 28,
    }),
    successCriteria: (_s, logs) =>
      hasAny(logs, 'Calcium Chloride', 'Calcium Gluconate'),
    failState: (state) => state.isArrested,
    hints: [
      'Calcium Chloride 1 g IV over 3 min — membrane stabilisation (works in 1–3 min)',
      'Sodium Bicarbonate 50 mEq IV — shifts K⁺ into cells',
      'Insulin 10 units IV + Dextrose 50% 50 mL — shifts K⁺ intracellular',
      'Salbutamol 10–20 mg nebulised — additive K⁺ shift',
      'Kayexalate / Calcium Resonium for elimination (delayed)',
      'AVOID Succinylcholine in: burns >8h, crush injury, denervation, rhabdomyolysis, prolonged immobility',
    ],
    patientInfo: {
      name: 'Brian Torres', age: 29, weight: 82, height: 179, asa: 3,
      allergies: ['NKDA'], procedure: 'Emergency Fasciotomy (Crush Injury)',
    },
  },
 
  {
    id: 'hypoglycemia',
    name: 'Intraoperative Severe Hypoglycaemia',
    category: 'metabolic',
    difficulty: 'beginner',
    description:
      'Insulin-dependent diabetic on sliding scale. Unexplained tachycardia, sweating. ' +
      'POC glucose 2.1 mmol/L (38 mg/dL). Neuroglycopenia under anaesthesia is masked.',
    initialState: {
      ...baseState(),
      hr: 132, bpSys: 148, bpDia: 92, sweating: true,
      glucose: 38, rhythm: 'tachycardia',
    },
    triggerDelay: 60,
    triggerEvent: () => ({ seizures: true, rhythm: 'tachycardia', bpSys: 75 }),
    successCriteria: (state, logs) =>
      state.glucose > 90 && hasAdministered(logs, 'Dextrose'),
    failState: (state) => state.seizures || state.glucose < 20,
    hints: [
      'Dextrose 50% — 25–50 mL IV (12.5–25 g glucose); recheck in 15 min',
      'If no IV access: Glucagon 1 mg IM',
      'Target glucose 6–10 mmol/L (108–180 mg/dL) intraoperatively',
      'Recheck q15–30 min until stable',
      'Suspend insulin infusion; reduce any dextrose-free IV fluids',
      'High suspicion under GA — tachycardia + sweating may be the only signs',
    ],
    patientInfo: {
      name: 'Agnes Holt', age: 74, weight: 67, height: 158, asa: 3,
      allergies: ['NKDA'], procedure: 'Cataract Surgery',
    },
  },
 
  {
    id: 'thyroid_storm',
    name: 'Thyroid Storm (Thyrotoxic Crisis)',
    category: 'metabolic',
    difficulty: 'advanced',
    description:
      'Poorly-controlled Graves' disease. Intraoperative: HR 172, temp 39.8°C and rising, ' +
      'extreme agitation, new AF. Precipitant: surgical stress. Multi-organ threat.',
    initialState: {
      ...baseState(),
      hr: 172, temp: 39.8, rhythm: 'afib',
      bpSys: 155, bpDia: 88, sweating: true, co: 9.5,
    },
    triggerDelay: 60,
    triggerEvent: () => ({
      temp: 41.0, hr: 188, bpSys: 78, rhythm: 'vfib', isArrested: true,
    }),
    successCriteria: (state, logs) =>
      state.temp < 38.5 && state.hr < 120 &&
      hasAny(logs, 'Propylthiouracil', 'PTU', 'Methimazole', 'Propranolol', 'Esmolol'),
    failState: (state) => state.isArrested || state.temp > 42,
    hints: [
      'Propylthiouracil (PTU) 600 mg loading via NGT then 200 mg q8h (blocks new hormone synthesis)',
      'Potassium Iodide (SSKI) 5 drops q8h — given 1 h AFTER PTU (blocks thyroid hormone release)',
      'Propranolol 0.5–1 mg IV increments for rate control (also blocks T4→T3 conversion)',
      'Hydrocortisone 100 mg IV q8h — prevents adrenal insufficiency + blocks conversion',
      'Aggressive cooling: cooling blanket, ice packs, paracetamol (NOT aspirin — displaces T4)',
      'Refer to ICU; consult endocrinology; Burch-Wartofsky score guides severity',
    ],
    patientInfo: {
      name: 'Yasmin Al-Farsi', age: 33, weight: 55, height: 162, asa: 4,
      allergies: ['Aspirin'], procedure: 'Emergency Appendectomy',
    },
  },
 
  {
    id: 'adrenal_crisis',
    name: 'Intraoperative Adrenal Crisis',
    category: 'metabolic',
    difficulty: 'advanced',
    description:
      'Patient on long-term steroids, did not receive stress dose. Refractory hypotension, ' +
      'hyponatraemia (Na 128), hyperkalaemia, glucocorticoid-deficient vasoplegic shock.',
    initialState: {
      ...baseState(),
      bpSys: 64, bpDia: 36, hr: 118, rhythm: 'tachycardia',
      svr: 380, pallor: 0.5, co: 3.8,
    },
    successCriteria: (state, logs) =>
      state.bpSys > 90 && hasAdministered(logs, 'Hydrocortisone'),
    failState: (state) => state.bpSys < 40 || state.status === 'dead',
    hints: [
      'Hydrocortisone 100 mg IV STAT — this is the definitive treatment',
      'Vasopressors (Norepinephrine) as bridge — refractory to pressors until cortisol replaced',
      'Dextrose-saline 500 mL IV — corrects hypoglycaemia + volume',
      'Normal saline to correct hyponatraemia (avoid rapid correction >10 mEq/24h)',
      'Any patient on ≥5 mg prednisolone/day for >3 weeks needs stress dosing',
      'Stress dose: Hydrocortisone 50 mg IV q6h for major surgery',
    ],
    patientInfo: {
      name: 'Philip Turner', age: 62, weight: 82, height: 173, asa: 4,
      allergies: ['NKDA'], procedure: 'Bowel Resection (Crohn's Disease, on prednisolone 20 mg/day)',
    },
  },
 
  {
    id: 'turp_syndrome',
    name: 'TURP Syndrome (Dilutional Hyponatraemia)',
    category: 'metabolic',
    difficulty: 'intermediate',
    description:
      'Spinal anaesthetic TURP. Rising confusion (unusual under spinal), bradycardia, ' +
      'BP changing, serum Na 118 mEq/L. Glycine irrigation absorption: >2 L.',
    initialState: {
      ...baseState(),
      hr: 48, bpSys: 155, bpDia: 95, rhythm: 'bradycardia',
      bis: 65, seizures: false,
    },
    triggerDelay: 45,
    triggerEvent: () => ({ seizures: true, bpSys: 80, hr: 38 }),
    successCriteria: (state, logs) =>
      !state.seizures && hasAny(logs, 'Hypertonic saline', '3% NaCl', 'stop irrigation', 'Furosemide'),
    failState: (state) => state.seizures && state.status === 'dead',
    hints: [
      'Stop irrigation fluid immediately — tell surgeon',
      'Hypertonic saline 3% — 100–150 mL over 15–20 min (target Na rise 1–2 mEq/L/h)',
      'Furosemide 20–40 mg IV — promotes free water excretion',
      'Do NOT correct Na >10–12 mEq/L in 24 h — risk of central pontine myelinolysis',
      'Benzodiazepine for seizures (Midazolam 2–4 mg IV)',
      'Monitor Na q1h until stable; ICU admission',
    ],
    patientInfo: {
      name: 'Walter Hughes', age: 71, weight: 84, height: 172, asa: 3,
      allergies: ['NKDA'], procedure: 'Transurethral Resection of Prostate',
    },
  },
 
  {
    id: 'methemoglobinemia',
    name: 'Methaemoglobinaemia',
    category: 'metabolic',
    difficulty: 'intermediate',
    description:
      'Benzocaine spray for awake FOI. SpO2 stuck at 84–86% despite 100% FiO2, patient not cyanosed. ' +
      'Co-oximetry: metHb 28%. Pulse oximetry unreliable.',
    initialState: {
      ...baseState(),
      spo2: 85, fio2: 1.0, cyanosis: 0.2, rr: 22, hr: 112,
    },
    successCriteria: (state, logs) =>
      state.spo2 > 94 && hasAdministered(logs, 'Methylene blue'),
    failState: (state) => state.spo2 < 72 || state.isArrested,
    hints: [
      'Diagnose with co-oximetry (arterial blood gas) — standard SpO2 reads ~85% regardless of true saturation',
      'Stop the offending agent (benzocaine, prilocaine, dapsone, nitrates)',
      'Methylene Blue 1–2 mg/kg IV over 5 min — restores haemoglobin within 30–60 min',
      'Repeat 1 mg/kg if inadequate response (max 7 mg/kg)',
      'Methylene Blue is INEFFECTIVE in G6PD deficiency — use exchange transfusion',
      '100% FiO2 increases dissolved oxygen as a bridge',
    ],
    patientInfo: {
      name: 'Claire Dupont', age: 44, weight: 60, height: 164, asa: 2,
      allergies: ['NKDA'], procedure: 'Awake Fibreoptic Intubation (difficult airway)',
    },
  },
 
  // ══════════════════════════════════════════════════════════
  //  OBSTETRIC
  // ══════════════════════════════════════════════════════════
 
  {
    id: 'aortocaval_compression',
    name: 'Aortocaval Compression Syndrome',
    category: 'cardiovascular',
    difficulty: 'beginner',
    description:
      'Term parturient, supine on table. Sudden hypotension 72/40, HR 108, fetal bradycardia. ' +
      'Gravid uterus compressing inferior vena cava.',
    initialState: {
      ...baseState(),
      bpSys: 72, bpDia: 40, hr: 108, rhythm: 'tachycardia',
    },
    successCriteria: (state, logs) =>
      state.bpSys > 100 && hasAny(logs, 'left tilt', 'lateral displacement', 'wedge'),
    failState: (state) => state.bpSys < 50 || state.status === 'dead',
    hints: [
      'Manual left uterine displacement OR 15° left lateral tilt — restores venous return immediately',
      'Ephedrine 5–10 mg IV (mixed α/β — preserves uterine blood flow better than pure α)',
      'Phenylephrine 50–100 mcg IV is acceptable (evidence shows no fetal compromise at term)',
      'FiO2 1.0 via face mask',
      'Check for other causes: haemorrhage, high spinal, amniotic fluid embolism',
    ],
    patientInfo: {
      name: 'Nora Blackwood', age: 31, weight: 82, height: 166, asa: 1,
      allergies: ['NKDA'], procedure: 'Elective Caesarean Section (term)',
    },
  },
 
  {
    id: 'amniotic_fluid_embolism',
    name: 'Amniotic Fluid Embolism',
    category: 'cardiovascular',
    difficulty: 'advanced',
    description:
      'Immediately post-delivery: sudden cardiovascular collapse, SpO2 80, seizures, ' +
      'massive coagulopathy. DIC developing. AFE is catastrophic.',
    initialState: {
      ...baseState(),
      isArrested: true, rhythm: 'pea', bpSys: 0, bpDia: 0,
      spo2: 62, seizures: true, isIntubated: false, pallor: 0.9,
    },
    successCriteria: (_s, logs) =>
      hasAny(logs, 'CPR', 'defibrillat') &&
      hasAny(logs, 'Cryoprecipitate', 'FFP', 'TXA', 'Tranexamic'),
    failState: (state) => state.status === 'dead',
    hints: [
      'CALL CODE — maximum resuscitation team including obstetricians, haematology, ICU',
      'CPR with left uterine displacement if undelivered; perimortem C-section within 4 min',
      'Intubate immediately — 100% FiO2',
      'Massive transfusion: 1:1:1 PRBCs:FFP:Platelets + Cryoprecipitate + TXA 1 g',
      'DIC is universal — replace clotting factors aggressively',
      'Consider extracorporeal support (VA-ECMO) for refractory cardiac failure',
      'Prognosis is poor; expert multidisciplinary care is the only intervention',
    ],
    patientInfo: {
      name: 'Sophie Laurent', age: 34, weight: 74, height: 170, asa: 1,
      allergies: ['NKDA'], procedure: 'Spontaneous Vaginal Delivery',
    },
  },
 
  // ══════════════════════════════════════════════════════════
  //  PAEDIATRIC
  // ══════════════════════════════════════════════════════════
 
  {
    id: 'paeds_laryngospasm',
    name: 'Paediatric Laryngospasm on Induction',
    category: 'airway',
    difficulty: 'intermediate',
    description:
      'Light anaesthesia on induction. 4-year-old: complete laryngospasm, SpO2 rapidly falling. ' +
      'High-risk: small FRC, high metabolic demand — hypoxia develops in <60 s.',
    initialState: {
      ...baseState(),
      isLaryngospasm: true, spo2: 90, hr: 148, rr: 0, isApneic: true,
    },
    triggerDelay: 20,
    triggerEvent: () => ({
      spo2: 68, hr: 42, rhythm: 'bradycardia', cyanosis: 0.6,
    }),
    successCriteria: (state, logs) =>
      !state.isLaryngospasm && state.spo2 > 95 &&
      hasAny(logs, 'Succinylcholine', 'jaw-thrust', 'CPAP'),
    failState: (state) => state.spo2 < 60 || state.isArrested,
    hints: [
      'Tight mask CPAP + jaw thrust 15–20 cmH2O — may break partial laryngospasm',
      'Succinylcholine 2 mg/kg IV (4 mg/kg IM if no IV access — use anterior thigh)',
      'Bradycardia in children during laryngospasm = hypoxia, not vagal — oxygenate first',
      'Atropine 0.02 mg/kg IV if bradycardia persists after oxygen restored',
      'Have small ETT/LMA ready — intubate if CPAP and sux fail',
      'Deepen anaesthesia before airway manipulation to prevent recurrence',
    ],
    patientInfo: {
      name: 'Liam Thompson', age: 4, weight: 16, height: 102, asa: 1,
      allergies: ['NKDA'], procedure: 'Elective Tonsillectomy',
    },
  },
 
  {
    id: 'paeds_cardiac_arrest',
    name: 'Paediatric Perioperative Cardiac Arrest',
    category: 'cardiovascular',
    difficulty: 'advanced',
    description:
      'Intraoperative. 6-year-old: SpO2 undetectable, HR 0, pulseless. ' +
      'Weight 20 kg. All drug doses must be weight-based.',
    initialState: {
      ...baseState(),
      isArrested: true, rhythm: 'asystole', hr: 0, bpSys: 0,
      spo2: 30, pallor: 1.0,
    },
    successCriteria: (_s, logs) =>
      hasAny(logs, 'CPR', 'chest compression') && hasAdministered(logs, 'Epinephrine'),
    failState: (state) => state.status === 'dead',
    hints: [
      'CPR: 100–120/min, 1/3 chest depth (approximately 4–5 cm)',
      'Epinephrine 0.01 mg/kg IV = 0.2 mg for 20 kg child',
      'Defibrillation if shockable: 4 J/kg biphasic = 80 J',
      'Amiodarone 5 mg/kg IV if shockable after 3 shocks',
      'Intubate with appropriately sized ETT: (age/4 + 4) uncuffed or (age/4 + 3.5) cuffed',
      'Treat reversible causes (4 Hs + 4 Ts)',
    ],
    patientInfo: {
      name: 'Karim Saleh', age: 6, weight: 20, height: 116, asa: 2,
      allergies: ['NKDA'], procedure: 'Laparoscopic Appendectomy',
    },
  },
];
 
// ─── helpers ─────────────────────────────────────────────────────────────────
 
export const getScenarioById = (id: string): Scenario | undefined =>
  SCENARIOS.find((s) => s.id === id);
 
export const getScenariosByCategory = (category: string): Scenario[] =>
  SCENARIOS.filter((s) => s.category === category);
 
export const getScenariosByDifficulty = (difficulty: string): Scenario[] =>
  SCENARIOS.filter((s) => s.difficulty === difficulty);
