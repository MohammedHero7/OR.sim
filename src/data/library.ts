// Static reference content for the in-app Library.
// Drug data lives in pharmacology.ts (already enriched with classLabel + details).

export interface AirwayTechnique {
  id: string;
  name: string;
  category: 'supraglottic' | 'tracheal' | 'surgical' | 'mask' | 'awake' | 'rescue';
  shortDescription: string;
  indications: string[];
  contraindications: string[];
  procedure: string[];
  complications: string[];
  imageEmoji: string; // simple visual marker; real artwork to be dropped in later
  imageColor: string; // tailwind bg utility for the placeholder
}

export const AIRWAY_TECHNIQUES: AirwayTechnique[] = [
  {
    id: 'face_mask',
    name: 'Face Mask Ventilation',
    category: 'mask',
    shortDescription:
      'Bag-valve-mask or anaesthesia-circuit mask ventilation — first-line during induction and the safety net for any failed airway.',
    indications: ['Pre-oxygenation', 'Brief procedures', 'Bridge during induction', 'CICO bridge'],
    contraindications: ['Full stomach (regurgitation risk)', 'Facial trauma preventing seal', 'Severe craniofacial deformity'],
    procedure: [
      'Position the head: sniffing position, ear-to-sternal-notch alignment',
      'Two-handed E-C grip if difficult; jaw-thrust to open airway',
      'Squeeze bag with smooth 1 s breaths, watch chest rise',
      'Confirm capnography square wave',
      'Consider OPA / NPA if obstructed',
    ],
    complications: ['Gastric insufflation', 'Aspiration', 'Inadequate ventilation', 'Mask injury / corneal abrasion'],
    imageEmoji: '😮‍💨',
    imageColor: 'bg-blue-100',
  },
  {
    id: 'lma',
    name: 'Laryngeal Mask Airway (LMA)',
    category: 'supraglottic',
    shortDescription:
      'Cuffed supraglottic device sitting in the hypopharynx — fast and reliable for routine elective cases without aspiration risk.',
    indications: ['Routine GA in NPO patients', 'Failed intubation rescue', 'Day-case surgery'],
    contraindications: ['Full stomach / non-fasted', 'Severe GERD', 'Pharyngeal pathology', 'High airway pressures expected'],
    procedure: [
      'Choose size by weight (3 = 30–50 kg, 4 = 50–70 kg, 5 = 70–100 kg)',
      'Lubricate posterior surface only',
      'Insert with deflated cuff along hard palate, advance until resistance',
      'Inflate cuff to manufacturer\'s volume (or pilot pressure 60 cm H₂O)',
      'Confirm capnography, bilateral chest rise, no leak <20 cm H₂O',
    ],
    complications: ['Malposition', 'Aspiration', 'Sore throat', 'Nerve injury (lingual / hypoglossal)', 'Laryngospasm on insertion'],
    imageEmoji: '🫁',
    imageColor: 'bg-emerald-100',
  },
  {
    id: 'direct_laryngoscopy',
    name: 'Direct Laryngoscopy + ETT',
    category: 'tracheal',
    shortDescription:
      'Macintosh / Miller blade laryngoscopy with cuffed endotracheal tube — gold standard definitive airway.',
    indications: ['GA with full-stomach risk', 'Major / long surgery', 'Prone / lateral position', 'Need for high airway pressure'],
    contraindications: ['Anticipated difficult airway → use video / awake technique', 'Cervical spine instability'],
    procedure: [
      'Pre-oxygenate to ETO₂ ≥ 90%',
      'Induce: propofol / etomidate ± opioid',
      'Paralyse: succinylcholine 1 mg/kg or rocuronium 1.0–1.2 mg/kg',
      'Sniffing position; Mac3 left hand; sweep tongue left',
      'Lift handle along axis (do not lever on teeth)',
      'Pass cuffed ETT through cords, inflate cuff (20–30 cm H₂O)',
      'Confirm: capnography ≥ 3 sustained waveforms, bilateral breath sounds, depth marker',
      'Secure tape, connect to circuit, set ventilator',
    ],
    complications: ['Dental injury', 'Oesophageal intubation', 'Endobronchial intubation', 'Hypoxia from prolonged attempt', 'Hypertension / arrhythmia'],
    imageEmoji: '🔦',
    imageColor: 'bg-indigo-100',
  },
  {
    id: 'video_laryngoscopy',
    name: 'Video Laryngoscopy',
    category: 'tracheal',
    shortDescription:
      'Indirect laryngoscopy with hyperangulated or Mac-shaped blade and a screen — first-line in many centres for any anticipated difficult airway.',
    indications: ['Anticipated difficult laryngoscopy', 'Cervical immobility', 'Teaching', 'Failed DL rescue'],
    contraindications: ['Limited mouth opening (< 2 cm) for hyperangulated blades'],
    procedure: [
      'Same induction / paralysis as DL',
      'Insert blade midline, no need to align axes (hyperangulated)',
      'View glottis on screen; pass tube along blade channel or over stylet',
      'Confirm placement as for DL',
    ],
    complications: ['Pharyngeal trauma from rigid stylet', 'Tube-soft-tissue mismatch (sees but cannot pass)'],
    imageEmoji: '📺',
    imageColor: 'bg-purple-100',
  },
  {
    id: 'awake_fiberoptic',
    name: 'Awake Fiberoptic Intubation',
    category: 'awake',
    shortDescription:
      'Topicalised, lightly-sedated patient retains airway reflexes while a flexible fibrescope places the ETT — cornerstone for the known difficult airway.',
    indications: ['Known / anticipated difficult airway', 'Cervical spine pathology', 'Awake assessment of airway needed'],
    contraindications: ['Uncooperative patient', 'Local anaesthetic allergy', 'Heavy bleeding', 'Imminent airway obstruction'],
    procedure: [
      'Antisialagogue (glycopyrrolate 0.2 mg)',
      'Topicalise: nebulised 4 % lidocaine, transtracheal injection, +/- superior laryngeal nerve block',
      'Light sedation: dexmedetomidine or remifentanil — keep spontaneously breathing',
      'Pass loaded ETT over scope into trachea, confirm carina',
      'Slide tube off scope, confirm capnography, then induce',
    ],
    complications: ['Local anaesthetic toxicity', 'Loss of airway from over-sedation', 'Bleeding / failure'],
    imageEmoji: '🪡',
    imageColor: 'bg-amber-100',
  },
  {
    id: 'rsi',
    name: 'Rapid Sequence Induction (RSI)',
    category: 'tracheal',
    shortDescription:
      'Pre-oxygenate → induce + paralyse in rapid succession with cricoid pressure → intubate without intervening mask ventilation. Used in the full-stomach / aspiration-risk patient.',
    indications: ['Non-fasted patient requiring GA', 'Pregnancy after second trimester', 'Bowel obstruction', 'Emergency surgery', 'GERD with hiatus hernia'],
    contraindications: ['Anticipated difficult airway (relative — consider awake technique)'],
    procedure: [
      'Pre-oxygenate 3–5 min, ETO₂ ≥ 90%',
      'Induction agent at full dose (propofol 2 mg/kg or etomidate 0.3 mg/kg)',
      'Succinylcholine 1.5 mg/kg or rocuronium 1.2 mg/kg, immediately',
      'Apply cricoid pressure (controversial — modified RSI in many centres)',
      'No mask ventilation while waiting for paralysis (unless sat falling)',
      'Intubate at 45–60 s, confirm, release cricoid',
    ],
    complications: ['Hypotension (especially with propofol)', 'Hypoxia if intubation fails / delayed', 'Aspiration if technique fails', 'Sux side-effects (bradycardia, hyperkalaemia)'],
    imageEmoji: '⏱',
    imageColor: 'bg-red-100',
  },
  {
    id: 'cricothyrotomy',
    name: 'Surgical Cricothyrotomy',
    category: 'surgical',
    shortDescription:
      'Front-of-neck airway through the cricothyroid membrane — final rescue in CICO ("can\'t intubate, can\'t oxygenate"). Trained surgical, scalpel-bougie, or kit-based techniques.',
    indications: ['CICO scenario', 'Failed intubation + failed mask + failed SGA', 'Upper airway obstruction blocking oral / nasal route'],
    contraindications: ['NONE in true CICO — this is a life-saving manoeuvre'],
    procedure: [
      'Extend neck, identify cricothyroid membrane between thyroid and cricoid cartilages',
      'Vertical 8 cm midline skin incision (scalpel #10)',
      'Horizontal stab through cricothyroid membrane',
      'Insert bougie caudally, railroad cuffed 6.0 ETT or tracheostomy tube over bougie',
      'Inflate cuff, ventilate, confirm with capnography',
    ],
    complications: ['Bleeding', 'False passage', 'Posterior tracheal wall injury', 'Subcutaneous emphysema', 'Subglottic stenosis (late)'],
    imageEmoji: '🆘',
    imageColor: 'bg-rose-100',
  },
];

export interface AnesthesiaType {
  id: string;
  name: string;
  category: 'general' | 'regional' | 'mac' | 'local' | 'combined';
  shortDescription: string;
  indications: string[];
  contraindications: string[];
  components: string[];
  advantages: string[];
  disadvantages: string[];
  imageEmoji: string;
  imageColor: string;
}

export const ANESTHESIA_TYPES: AnesthesiaType[] = [
  {
    id: 'general',
    name: 'General Anesthesia',
    category: 'general',
    shortDescription:
      'Drug-induced reversible loss of consciousness with amnesia, analgesia, and (usually) immobility. Patient does not respond to noxious stimulus.',
    indications: ['Major intracavitary surgery', 'Surgery requiring paralysis', 'Patient preference', 'Inability to cooperate with regional'],
    contraindications: ['Severe cardiovascular instability without optimisation', 'Known difficult airway without preparation'],
    components: [
      'Hypnosis (loss of consciousness): propofol, sevoflurane, ketamine',
      'Analgesia: opioids, ketamine, regional adjunct',
      'Muscle relaxation (if needed): rocuronium, succinylcholine, cisatracurium',
      'Autonomic stability: titration of agents, vasoactives',
    ],
    advantages: ['Definitive airway control', 'Patient amnesia', 'Suitable for any procedure', 'Rapid titration'],
    disadvantages: ['Haemodynamic instability', 'Postoperative nausea / vomiting', 'Sore throat from intubation', 'Slower wake-up than regional'],
    imageEmoji: '💤',
    imageColor: 'bg-indigo-100',
  },
  {
    id: 'spinal',
    name: 'Spinal (Subarachnoid) Block',
    category: 'regional',
    shortDescription:
      'Single shot of local anaesthetic into the CSF below L1 — dense, fast, time-limited block of all modalities below the level reached.',
    indications: ['Lower limb / pelvic surgery', 'Cesarean section', 'Hip / knee replacement', 'TURP, urological cases'],
    contraindications: ['Patient refusal', 'Coagulopathy / anticoagulation', 'Local infection at site', 'Severe aortic / mitral stenosis', 'Raised intracranial pressure'],
    components: [
      'LA: bupivacaine 0.5 % heavy (10–15 mg) or hyperbaric',
      'Adjuncts: fentanyl 10–25 mcg, morphine 0.1–0.2 mg',
      'Single-shot, 25–27 G pencil-point needle below L1 (usually L3–L4)',
    ],
    advantages: ['Excellent operating conditions', 'Awake patient', 'Reduced VTE / blood loss', 'Postop analgesia from intrathecal opioid'],
    disadvantages: ['Hypotension from sympathectomy', 'Post-dural-puncture headache', 'High / total spinal', 'Limited duration (~2–3 h)'],
    imageEmoji: '💉',
    imageColor: 'bg-sky-100',
  },
  {
    id: 'epidural',
    name: 'Epidural Anesthesia / Analgesia',
    category: 'regional',
    shortDescription:
      'Catheter in the epidural space allowing continuous or top-up dosing — slower onset than spinal, segmental block, suitable for intra- and postoperative analgesia.',
    indications: ['Labour analgesia', 'Thoracic / abdominal surgery (combined with GA)', 'Postoperative analgesia', 'Chronic cancer pain'],
    contraindications: ['Same as spinal', 'Patient unable to lie still', 'Inability to assess motor block postop'],
    components: [
      'Loss-of-resistance to saline/air with Tuohy 17-G needle',
      'Catheter threaded 3–5 cm into epidural space',
      'Test dose: 3 mL lidocaine 1.5 % with epinephrine',
      'Maintenance: bupivacaine 0.0625–0.125 % +/- fentanyl infusion',
    ],
    advantages: ['Titratable', 'Long duration via catheter', 'Segmental block (sparing motor when low concentration)', 'Excellent postop analgesia'],
    disadvantages: ['Slower onset (15–20 min)', 'Patchy / unilateral block possible', 'Risk of accidental dural puncture / total spinal', 'Epidural haematoma / abscess (rare)'],
    imageEmoji: '🧷',
    imageColor: 'bg-teal-100',
  },
  {
    id: 'peripheral_nerve_block',
    name: 'Peripheral Nerve Block',
    category: 'regional',
    shortDescription:
      'Ultrasound- and/or nerve-stimulator-guided injection of LA around peripheral nerves — provides limb anaesthesia and prolonged postoperative analgesia.',
    indications: ['Upper limb surgery (interscalene, supraclavicular, axillary)', 'Lower limb surgery (femoral, sciatic, popliteal)', 'Postoperative analgesia', 'Patient unfit for GA / regional neuraxial'],
    contraindications: ['Local infection', 'Coagulopathy (relative for deep blocks)', 'Pre-existing neuropathy in distribution', 'Patient refusal'],
    components: [
      'Ultrasound probe + 22-G insulated block needle',
      'LA: ropivacaine 0.5 % or bupivacaine 0.5 %, 10–30 mL',
      'Adjuncts: dexamethasone, clonidine to prolong block',
    ],
    advantages: ['Avoids GA + airway risk', 'Excellent postop analgesia (8–24 h)', 'Reduced opioid requirement', 'Faster discharge'],
    disadvantages: ['Block failure', 'Local anaesthetic systemic toxicity (LAST)', 'Nerve injury', 'Variable onset / duration'],
    imageEmoji: '🎯',
    imageColor: 'bg-fuchsia-100',
  },
  {
    id: 'mac',
    name: 'Monitored Anesthesia Care (MAC)',
    category: 'mac',
    shortDescription:
      'Titrated sedation + analgesia + amnesia with continuous monitoring — patient breathes spontaneously, can be roused. Sliding scale from minimal sedation to deep sedation.',
    indications: ['Endoscopy (GI, bronchoscopy)', 'Cardiac catheterisation', 'Cataract surgery with topical', 'Cosmetic procedures'],
    contraindications: ['Anticipated airway compromise', 'Procedure requiring immobility', 'Patient inability to tolerate awake state'],
    components: [
      'Propofol infusion (25–75 mcg/kg/min) ± remifentanil',
      'Or midazolam + fentanyl titrated boluses',
      'Or dexmedetomidine for cooperative sedation',
      'Continuous SpO₂, ECG, NIBP, ETCO₂ monitoring',
    ],
    advantages: ['Faster recovery vs GA', 'Less PONV', 'Lower drug load', 'Patient often able to communicate'],
    disadvantages: ['Risk of deeper-than-intended sedation → airway loss', 'Requires same vigilance as GA', 'Patient movement / awareness'],
    imageEmoji: '👁',
    imageColor: 'bg-yellow-100',
  },
  {
    id: 'local',
    name: 'Local Infiltration',
    category: 'local',
    shortDescription:
      'Direct injection of local anaesthetic into the surgical field — performed by surgeon, with or without anaesthetist support. The simplest form of anaesthesia.',
    indications: ['Skin lesions / biopsies', 'Minor procedures', 'Wound closure', 'Adjunct to regional / GA'],
    contraindications: ['Infected tissue', 'LA allergy', 'Field block insufficient for procedure depth'],
    components: [
      'Lidocaine 1–2 % ± epinephrine (max 7 mg/kg with epi)',
      'Bupivacaine 0.25–0.5 % for prolonged action',
      'Buffer with bicarbonate to reduce sting',
    ],
    advantages: ['Minimal systemic effect', 'Office-based', 'Cheap', 'Fast'],
    disadvantages: ['Limited area / depth', 'LA toxicity if dose exceeded', 'Patient awareness', 'Tissue distortion of surgical field'],
    imageEmoji: '🩹',
    imageColor: 'bg-lime-100',
  },
  {
    id: 'combined',
    name: 'Combined GA + Regional',
    category: 'combined',
    shortDescription:
      'GA for airway control + regional technique (epidural, paravertebral, plane block) for analgesia — best of both for major thoracic / abdominal surgery.',
    indications: ['Open thoracotomy', 'Upper abdominal surgery', 'Major orthopaedics', 'Patients in whom postop analgesia is critical'],
    contraindications: ['Combined contraindications of either component'],
    components: [
      'Standard GA induction + maintenance',
      'Pre-operative epidural / nerve block / fascial plane block',
      'Reduced opioid requirement intra-op',
      'Catheter continued postop for analgesia',
    ],
    advantages: ['Lower MAC requirement → faster wake-up', 'Excellent postop pain control', 'Reduced PONV / opioid', 'Earlier mobilisation'],
    disadvantages: ['Two procedures = two sets of risks', 'Time investment pre-op', 'Hypotension from regional + GA stack'],
    imageEmoji: '🪢',
    imageColor: 'bg-violet-100',
  },
];
