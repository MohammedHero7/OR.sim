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
});

function hasAdministered(logs: ActionLog[], drug: string): boolean {
  return logs.some(
    (l) => l.actionType === 'medication' && l.description.toLowerCase().includes(drug.toLowerCase())
  );
}

export const SCENARIOS: Scenario[] = [
  {
    id: 'standard_rsi',
    name: 'Standard RSI',
    category: 'routine',
    difficulty: 'beginner',
    description:
      'Routine rapid sequence intubation. Pre-oxygenate, induce with Propofol, paralysis with Succinylcholine, intubate successfully.',
    initialState: baseState(),
    successCriteria: (state, logs) =>
      state.isIntubated &&
      hasAdministered(logs, 'Propofol') &&
      (hasAdministered(logs, 'Succinylcholine') || hasAdministered(logs, 'Rocuronium')),
    failState: (state) => state.spo2 < 85 && state.status === 'alive',
    hints: ['Pre-oxygenate first', 'Propofol 2mg/kg IV', 'Succinylcholine 1.5mg/kg IV', 'Intubate at 45-60s'],
    patientInfo: {
      name: 'James Harlow',
      age: 45,
      weight: 80,
      height: 178,
      asa: 2,
      allergies: ['NKDA'],
      procedure: 'Laparoscopic Cholecystectomy',
    },
  },
  {
    id: 'propofol_hypotension',
    name: 'Propofol Hypotension',
    category: 'cardiovascular',
    difficulty: 'beginner',
    description:
      'RSI dose given. BP drops precipitously from 122/76 to 68/38 within 45 seconds. Treat hypotension.',
    initialState: { ...baseState() },
    triggerDelay: 40,
    triggerEvent: (state) => ({
      ...state,
      bpSys: 68,
      bpDia: 38,
      map: 48,
    }),
    successCriteria: (state) => state.bpSys > 90,
    failState: (state) => state.bpSys < 50 || state.status === 'dead',
    hints: ['Ephedrine 10mg IV', 'Phenylephrine 100mcg IV', 'Fluid bolus'],
    patientInfo: {
      name: 'Diane Weston',
      age: 68,
      weight: 65,
      height: 162,
      asa: 3,
      allergies: ['NKDA'],
      procedure: 'Total Hip Arthroplasty',
    },
  },
  {
    id: 'cant_intubate_cant_ventilate',
    name: "Can't Intubate / Can't Ventilate",
    category: 'airway',
    difficulty: 'advanced',
    description:
      'Patient induced. Grade 4 airway — laryngoscopy fails. Mask ventilation impossible. SpO2 dropping rapidly.',
    initialState: {
      ...baseState(),
      spo2: 94,
      isApneic: true,
      isIntubated: false,
      isMasked: false,
    },
    successCriteria: (_state, logs) =>
      logs.some((l) => l.description.toLowerCase().includes('surgical airway') || l.description.toLowerCase().includes('cricothyrotomy')),
    failState: (state) => state.spo2 < 70 || state.status === 'dead',
    hints: ['Call for help — CICO emergency', 'Surgical airway / Cricothyrotomy', 'Do NOT delay'],
    patientInfo: {
      name: 'Robert Kim',
      age: 55,
      weight: 105,
      height: 170,
      asa: 3,
      allergies: ['Latex'],
      procedure: 'Thyroid Surgery',
    },
  },
  {
    id: 'laryngospasm',
    name: 'Laryngospasm',
    category: 'airway',
    difficulty: 'intermediate',
    description:
      'Post-extubation. Patient stridorous, SpO2 dropping. Glottis is clamped shut.',
    initialState: {
      ...baseState(),
      isIntubated: false,
      spo2: 92,
      rr: 20,
    },
    successCriteria: (state, logs) =>
      state.spo2 > 95 &&
      (hasAdministered(logs, 'Succinylcholine') || logs.some((l) => l.description.toLowerCase().includes('positive pressure'))),
    failState: (state) => state.spo2 < 80,
    hints: [
      'Apply CPAP with tight mask seal',
      'Jaw thrust / Larson maneuver',
      'Succinylcholine 0.1-0.5 mg/kg IV if refractory',
    ],
    patientInfo: {
      name: 'Mia Chen',
      age: 32,
      weight: 58,
      height: 165,
      asa: 1,
      allergies: ['Penicillin'],
      procedure: 'Tonsillectomy',
    },
  },
  {
    id: 'anaphylaxis',
    name: 'Anaphylaxis',
    category: 'cardiovascular',
    difficulty: 'advanced',
    description:
      'Rocuronium administered. Sudden cardiovascular collapse: BP 48/22, HR 145, severe bronchospasm. Life-threatening allergic reaction.',
    initialState: {
      ...baseState(),
      bpSys: 48,
      bpDia: 22,
      map: 31,
      hr: 145,
      spo2: 88,
      rr: 28,
      rhythm: 'tachycardia',
    },
    successCriteria: (state, logs) =>
      state.bpSys > 80 && hasAdministered(logs, 'Epinephrine'),
    failState: (state) => state.bpSys < 30 || state.status === 'dead',
    hints: [
      'Epinephrine 10-100mcg IV IMMEDIATELY',
      '1mg Epinephrine if cardiac arrest',
      'Diphenhydramine + Hydrocortisone adjuncts',
      'Large bore IV access + fluid bolus',
    ],
    patientInfo: {
      name: 'Thomas Grant',
      age: 44,
      weight: 88,
      height: 182,
      asa: 2,
      allergies: ['Unknown'],
      procedure: 'Right Inguinal Hernia Repair',
    },
  },
  {
    id: 'malignant_hyperthermia',
    name: 'Malignant Hyperthermia',
    category: 'metabolic',
    difficulty: 'advanced',
    description:
      'Succinylcholine administered. EtCO2 climbing past 80, temperature rising rapidly, tachycardia. Rare but lethal.',
    initialState: {
      ...baseState(),
      hr: 115,
      etco2: 68,
      temp: 38.8,
    },
    triggerDelay: 0,
    successCriteria: (state, logs) =>
      hasAdministered(logs, 'Dantrolene') && state.temp < 38.5,
    failState: (state) => state.temp > 41.5 || state.isArrested,
    hints: [
      'Dantrolene 2.5mg/kg IV IMMEDIATELY',
      'Hyperventilate — increase RR',
      'Stop triggering agents (volatile anesthetics)',
      'Active cooling measures',
    ],
    patientInfo: {
      name: 'Kevin Burke',
      age: 22,
      weight: 75,
      height: 180,
      asa: 1,
      allergies: ['Family Hx: MH'],
      procedure: 'ACL Repair',
    },
  },
  {
    id: 'vfib_arrest',
    name: 'Ventricular Fibrillation Arrest',
    category: 'cardiovascular',
    difficulty: 'advanced',
    description:
      'ECG shows chaotic ventricular fibrillation. No pulse, no BP, no EtCO2. Initiate ACLS immediately.',
    initialState: {
      ...baseState(),
      isArrested: true,
      rhythm: 'vfib',
      bpSys: 0,
      bpDia: 0,
      map: 0,
      etco2: 0,
      hr: 0,
      spo2: 70,
    },
    successCriteria: (_state, logs) =>
      logs.some((l) => l.description.toLowerCase().includes('defibrillat')) &&
      hasAdministered(logs, 'Epinephrine'),
    failState: (state) => state.status === 'dead',
    hints: [
      'Begin CPR immediately',
      'Defibrillate 200J biphasic',
      'Epinephrine 1mg IV q3-5min',
      'Amiodarone 300mg if refractory VF',
    ],
    patientInfo: {
      name: 'Samuel Ortiz',
      age: 62,
      weight: 90,
      height: 175,
      asa: 4,
      allergies: ['NKDA'],
      procedure: 'Coronary Bypass Graft',
    },
  },
  {
    id: 'intraop_mi',
    name: 'Intraoperative MI',
    category: 'cardiovascular',
    difficulty: 'advanced',
    description:
      'ST elevation appears on V5. BP dropping. New wall motion abnormality. Acute STEMI in the OR.',
    initialState: {
      ...baseState(),
      rhythm: 'st_elevation',
      stSegment: 4,
      bpSys: 88,
      bpDia: 52,
      hr: 105,
    },
    successCriteria: (state, logs) =>
      state.stSegment < 2 && hasAdministered(logs, 'Nitroglycerin'),
    failState: (state) => state.isArrested || state.status === 'dead',
    hints: [
      '100% FiO2',
      'Nitroglycerin infusion',
      'Notify cardiac surgery/cath lab',
      'Aspirin 325mg if feasible',
    ],
    patientInfo: {
      name: 'Patricia Hall',
      age: 71,
      weight: 72,
      height: 160,
      asa: 4,
      allergies: ['Contrast dye'],
      procedure: 'Carotid Endarterectomy',
    },
  },
  {
    id: 'high_spinal',
    name: 'High Spinal Block',
    category: 'neuro',
    difficulty: 'advanced',
    description:
      'Spinal placed for C-section. Patient suddenly apneic, BP 55/28, HR 38. Total spinal anesthesia.',
    initialState: {
      ...baseState(),
      isApneic: true,
      bpSys: 55,
      bpDia: 28,
      map: 37,
      hr: 38,
      spo2: 89,
      rhythm: 'bradycardia',
    },
    successCriteria: (state, logs) =>
      state.isIntubated && state.bpSys > 90 && hasAdministered(logs, 'Epinephrine'),
    failState: (state) => state.spo2 < 75 || state.status === 'dead',
    hints: [
      'Rapid sequence intubation',
      'Epinephrine 10-100mcg IV for cardiac support',
      'Fluid bolus + left uterine displacement',
      'Vasopressor infusion',
    ],
    patientInfo: {
      name: 'Laura Simmons',
      age: 28,
      weight: 78,
      height: 163,
      asa: 2,
      allergies: ['NKDA'],
      procedure: 'Cesarean Section',
    },
  },
  {
    id: 'massive_hemorrhage',
    name: 'Massive Hemorrhage',
    category: 'cardiovascular',
    difficulty: 'advanced',
    description:
      'Intraoperative vascular injury. BP 58/30, HR 138. Ongoing blood loss. Patient in hemorrhagic shock.',
    initialState: {
      ...baseState(),
      bpSys: 58,
      bpDia: 30,
      map: 39,
      hr: 138,
      spo2: 91,
      rhythm: 'tachycardia',
    },
    successCriteria: (state) => state.bpSys > 90 && state.hr < 110,
    failState: (state) => state.bpSys < 40 || state.status === 'dead',
    hints: [
      'Activate massive transfusion protocol (MTP)',
      'pRBCs + FFP + Platelets (1:1:1)',
      'Vasopressors: Norepinephrine or Epinephrine',
      'Tranexamic Acid (TXA) 1g IV',
    ],
    patientInfo: {
      name: 'Marcus Lee',
      age: 38,
      weight: 85,
      height: 183,
      asa: 2,
      allergies: ['NKDA'],
      procedure: 'Emergency Aortic Repair',
    },
  },
  {
    id: 'tension_pneumothorax',
    name: 'Tension Pneumothorax',
    category: 'airway',
    difficulty: 'advanced',
    description:
      'Central line placement. Sudden hypotension, SpO2 drop, tracheal deviation, absent right breath sounds, high airway pressure.',
    initialState: {
      ...baseState(),
      bpSys: 70,
      bpDia: 40,
      map: 50,
      spo2: 84,
      rr: 22,
      hr: 118,
    },
    successCriteria: (_state, logs) =>
      logs.some((l) => l.description.toLowerCase().includes('needle decompression') || l.description.toLowerCase().includes('chest tube')),
    failState: (state) => state.bpSys < 40 || state.status === 'dead',
    hints: [
      '14g needle 2nd intercostal space, MCL right side',
      'Then chest tube placement',
      'Do NOT wait for CXR in extremis',
    ],
    patientInfo: {
      name: 'Cynthia Moore',
      age: 55,
      weight: 70,
      height: 168,
      asa: 3,
      allergies: ['NKDA'],
      procedure: 'Esophagectomy',
    },
  },
  {
    id: 'svt',
    name: 'Supraventricular Tachycardia (SVT)',
    category: 'cardiovascular',
    difficulty: 'intermediate',
    description:
      'HR abruptly jumps to 185 bpm. Narrow complex, regular. BP dropping to 90/55.',
    initialState: {
      ...baseState(),
      hr: 185,
      bpSys: 90,
      bpDia: 55,
      rhythm: 'svt',
    },
    successCriteria: (state, logs) =>
      state.hr < 100 &&
      (hasAdministered(logs, 'Adenosine') || logs.some((l) => l.description.toLowerCase().includes('cardioversion'))),
    failState: (state) => state.bpSys < 60 || state.isArrested,
    hints: [
      'Adenosine 6mg RAPID push + 20mL flush',
      'If refractory: Adenosine 12mg',
      'If unstable: Synchronized cardioversion 50-100J',
    ],
    patientInfo: {
      name: 'Henry Zhang',
      age: 49,
      weight: 76,
      height: 174,
      asa: 2,
      allergies: ['NKDA'],
      procedure: 'Right Hemicolectomy',
    },
  },
  {
    id: 'delayed_emergence',
    name: 'Delayed Emergence',
    category: 'neuro',
    difficulty: 'intermediate',
    description:
      'Surgery ended 30 minutes ago. BIS is 28. Patient not waking. Assess: residual paralysis or narcosis?',
    initialState: {
      ...baseState(),
      bis: 28,
      rr: 4,
      tof: 1,
      isIntubated: true,
    },
    successCriteria: (state) => state.bis > 70 && state.tof === 4 && state.rr > 10,
    failState: (state) => state.spo2 < 88 && state.isIntubated === false,
    hints: [
      'Check TOF — if <4/4, give Sugammadex',
      'Check BIS — if <60, suspect narcosis',
      'Narcan 0.04mg increments if opioid-induced',
      'Rule out hypoglycemia, hypothermia',
    ],
    patientInfo: {
      name: 'Dorothy Evans',
      age: 79,
      weight: 60,
      height: 156,
      asa: 3,
      allergies: ['Morphine'],
      procedure: 'Femoral-Popliteal Bypass',
    },
  },
  {
    id: 'last',
    name: 'Local Anesthetic Systemic Toxicity (LAST)',
    category: 'neuro',
    difficulty: 'advanced',
    description:
      'Epidural test dose injected intravascularly. Patient seizing. V-Tach on ECG. Lipid rescue required.',
    initialState: {
      ...baseState(),
      seizures: true,
      rhythm: 'vt',
      hr: 165,
      bpSys: 75,
      bpDia: 40,
    },
    successCriteria: (state, logs) =>
      !state.seizures && hasAdministered(logs, 'Intralipid'),
    failState: (state) => state.isArrested || state.status === 'dead',
    hints: [
      'Intralipid 20% — 1.5mL/kg bolus IMMEDIATELY',
      'Intralipid infusion 0.25mL/kg/min',
      'Benzodiazepine for seizures',
      'Avoid propofol in cardiac toxicity',
    ],
    patientInfo: {
      name: 'Angela White',
      age: 36,
      weight: 65,
      height: 166,
      asa: 1,
      allergies: ['NKDA'],
      procedure: 'Thoracic Epidural Placement',
    },
  },
  {
    id: 'hyperkalemia',
    name: 'Succinylcholine-Induced Hyperkalemia',
    category: 'metabolic',
    difficulty: 'advanced',
    description:
      'Succinylcholine given to crush injury patient. Peaked T-waves, then sine wave pattern, cardiac arrest imminent.',
    initialState: {
      ...baseState(),
      rhythm: 'peaked_t',
      hr: 52,
      bpSys: 88,
      bpDia: 50,
    },
    successCriteria: (_state, logs) =>
      hasAdministered(logs, 'Calcium Chloride'),
    failState: (state) => state.isArrested,
    hints: [
      'Calcium Chloride 1g IV — membrane stabilizer',
      'Sodium Bicarbonate',
      'Insulin + Dextrose to shift K+ intracellular',
      'Hyperventilate',
    ],
    patientInfo: {
      name: 'Brian Torres',
      age: 29,
      weight: 82,
      height: 179,
      asa: 3,
      allergies: ['NKDA'],
      procedure: 'Emergency Fasciotomy',
    },
  },
  {
    id: 'smooth_emergence',
    name: 'Smooth Emergence',
    category: 'routine',
    difficulty: 'beginner',
    description:
      'Surgery complete. Turn off volatile agent, reverse paralytic, allow patient to emerge and extubate safely.',
    initialState: {
      ...baseState(),
      bis: 45,
      tof: 2,
      isIntubated: true,
      isParalyzed: true,
      rr: 6,
    },
    successCriteria: (state, logs) =>
      !state.isIntubated &&
      state.bis > 80 &&
      state.tof === 4 &&
      (hasAdministered(logs, 'Sugammadex') || hasAdministered(logs, 'Neostigmine')),
    failState: (state) => state.spo2 < 90 && !state.isIntubated,
    hints: [
      'Confirm TOF 4/4 before extubation',
      'Sugammadex 2-4mg/kg for Rocuronium reversal',
      'BIS should be >80 before extubation',
      'Have airway equipment available',
    ],
    patientInfo: {
      name: 'Frank Nguyen',
      age: 52,
      weight: 84,
      height: 176,
      asa: 2,
      allergies: ['NKDA'],
      procedure: 'Laparoscopic Colon Resection',
    },
  },
];

export const getScenarioById = (id: string): Scenario | undefined =>
  SCENARIOS.find((s) => s.id === id);

export const getScenariosByCategory = (category: string): Scenario[] =>
  SCENARIOS.filter((s) => s.category === category);
