// Rich library content per drug — kept separate from pharmacology.ts so the
// simulation engine isn't dragged through long prose.  Keyed by Medication.id.

import { DrugDetail } from '../types';

// Helper that builds a stable PubChem chemical-structure image URL from a name.
// Public REST endpoint, no auth, returns ~300×300 PNG.
export function pubchemImage(name: string): string {
  return `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(name)}/PNG`;
}

export const DRUG_DETAILS: Record<string, DrugDetail> = {
  // ─────────────── INDUCTION / HYPNOTICS ─────────────────────────────────
  propofol: {
    mechanism:
      'Potentiates GABA-A receptor chloride conductance — hyperpolarises neurones throughout the CNS, producing rapid loss of consciousness. Also has direct vasodilator and myocardial-depressant actions.',
    pharmacokinetics:
      'Highly lipophilic; onset 30–40 s. Three-compartment model: rapid redistribution gives a context-sensitive half-time of only 10–15 min after a single bolus, but rises substantially with prolonged infusion. Cleared hepatically (CYP2B6, CYP2C9) and extra-hepatically (lung, kidney). Awakening after 2 mg/kg bolus: 5–10 min.',
    indications: [
      'Induction of general anaesthesia',
      'Maintenance via TIVA (target-controlled infusion)',
      'ICU sedation (short-term)',
      'Procedural sedation / MAC',
      'Antiemetic effect at sub-hypnotic doses',
    ],
    contraindications: [
      'Allergy to soy / egg lecithin (relative — reformulated lipid emulsions exist)',
      'Severe haemodynamic instability without resuscitation',
      'Disorders of lipid metabolism (caution)',
      'Use in <3 yr olds for prolonged ICU sedation (PRIS)',
    ],
    sideEffects: [
      'Hypotension — vasodilation + cardiac depression',
      'Apnea (induction doses)',
      'Pain on injection (use larger vein, mix with lidocaine)',
      'Myoclonus / involuntary movements',
      'Discoloured urine (green) — benign',
    ],
    complications: [
      'Severe hypotension in elderly / hypovolaemic patients',
      'Propofol Infusion Syndrome (PRIS): metabolic acidosis, rhabdomyolysis, hyperkalaemia, cardiac failure — risk with > 4 mg/kg/h for > 48 h',
      'Hypertriglyceridaemia with prolonged infusions',
      'Bacterial contamination if vial > 6 h after opening',
      'Anaphylaxis (rare)',
    ],
    monitoring: ['BP (arterial line for high-risk inductions)', 'BIS / processed EEG for TIVA', 'Triglycerides + CK if > 24 h infusion', 'Capnography'],
    pearls: [
      'Co-administer lidocaine 20–40 mg or use a large vein to blunt injection pain.',
      'Reduce induction dose by 30–50 % in elderly, ASA 3+, hypovolaemia.',
      'For TIVA, use Schnider or Marsh model with effect-site targeting.',
      'Ampoule is a 1 % lipid emulsion — strict aseptic technique, discard after 6 h.',
    ],
  },

  ketamine: {
    mechanism:
      'Non-competitive NMDA receptor antagonist; also acts at opioid, monoaminergic, muscarinic and voltage-gated Na⁺ channels. Produces "dissociative anaesthesia": cortex disconnected from limbic system, preserved airway reflexes and respiration.',
    pharmacokinetics:
      'Onset IV 30 s, IM 3–5 min. Highly lipophilic. Hepatic CYP3A4 → norketamine (active, ⅓ potency). Elimination half-life 2–3 h. Effect terminated mainly by redistribution.',
    indications: [
      'Induction in haemodynamic instability / shock / asthma',
      'Bronchodilator in severe bronchospasm',
      'Analgesia (sub-anaesthetic doses 0.1–0.3 mg/kg)',
      'Field / battlefield anaesthesia (preserves spontaneous ventilation)',
      'Refractory depression (esketamine, separate dosing)',
      'Adjunct for chronic / opioid-tolerant pain',
    ],
    contraindications: [
      'Severe coronary artery disease (sympathomimetic effects)',
      'Uncontrolled hypertension',
      'Raised intraocular / intracranial pressure (relative — modern data are reassuring)',
      'Active psychosis',
    ],
    sideEffects: [
      'Hypertension and tachycardia',
      'Hypersalivation (give glycopyrrolate)',
      'Emergence phenomena: vivid dreams, hallucinations (mitigate with benzodiazepine)',
      'Nystagmus',
      'Increased uterine tone (avoid late pregnancy non-CS)',
    ],
    complications: [
      'Laryngospasm (paradoxically more common than other inductions)',
      'Severe hypertension → MI / haemorrhagic stroke in vulnerable patients',
      'Long-term abuse → ketamine cystitis (interstitial cystitis)',
      'Apnea with rapid push or large doses',
    ],
    monitoring: ['BP/HR — sympathomimetic surge', 'SpO₂', 'Saliva — suction available'],
    pearls: [
      'Pre-treat with antisialogogue + benzodiazepine to blunt secretions and emergence phenomena.',
      'Excellent choice in trauma + bronchospasm + status asthmaticus.',
      'IM 4–10 mg/kg works when no IV access.',
    ],
  },

  etomidate: {
    mechanism: 'Imidazole derivative; potentiates GABA-A receptor activity. Minimal cardiovascular effect at induction doses.',
    pharmacokinetics:
      'Onset 30–60 s. Distribution half-life 2–4 min, elimination half-life 2–5 h. Hepatic ester hydrolysis. Awake at ~7 min after a single dose.',
    indications: [
      'Induction in patients with cardiovascular instability (sepsis, trauma, ejection fraction < 40 %)',
      'Brief procedural sedation (cardioversion)',
      'Patients in whom propofol-induced hypotension is unsafe',
    ],
    contraindications: [
      'Known adrenal insufficiency (relative)',
      'Children < 10 yr (paucity of data, alternative agents available)',
      'Porphyria',
    ],
    sideEffects: [
      'Pain on injection',
      'Myoclonus (50–80 %) — pre-treat with midazolam or fentanyl',
      'Nausea / vomiting more than propofol',
      'Adrenocortical suppression for 6–24 h after a single dose (11β-hydroxylase inhibition)',
    ],
    complications: [
      'Adrenal suppression — increased mortality in septic ICU patients with continuous infusion (no longer used for ICU sedation)',
      'Severe myoclonus mimicking seizure',
      'Anaphylaxis (rare)',
    ],
    monitoring: ['Cortisol if used in septic patient (consider stress-dose steroid)'],
    pearls: [
      'First choice when haemodynamic stability is paramount and ketamine is contraindicated.',
      'Single bolus only — avoid infusion.',
      'Pretreat with fentanyl 1–2 mcg/kg + small midazolam to reduce myoclonus.',
    ],
  },

  midazolam: {
    mechanism: 'Short-acting benzodiazepine — potentiates GABA-A by increasing channel-opening frequency. Anxiolysis, amnesia, sedation, anticonvulsant.',
    pharmacokinetics:
      'Onset IV 1–3 min, IM 5 min. Half-life 1.5–2.5 h, longer in elderly / hepatic disease. Hepatic CYP3A4 → 1-hydroxymidazolam (active, renally cleared — accumulates in renal failure).',
    indications: [
      'Premedication / anxiolysis',
      'Procedural sedation',
      'Induction adjunct (co-induction with propofol)',
      'Status epilepticus (IV / IM / buccal)',
      'ICU sedation (short-term)',
    ],
    contraindications: [
      'Acute narrow-angle glaucoma',
      'Myasthenia gravis (use with extreme caution)',
      'Severe respiratory depression / sleep Apnea',
    ],
    sideEffects: [
      'Respiratory depression (especially with opioids — synergistic)',
      'Hypotension (mild)',
      'Anterograde amnesia',
      'Paradoxical agitation (especially in children, elderly)',
      'Prolonged sedation in renal failure',
    ],
    complications: [
      'Respiratory arrest if combined with opioid in opioid-naïve patient',
      'Withdrawal syndrome with prolonged infusion',
      'Delirium in elderly ICU patients (stop benzodiazepines for daily wake-up trials)',
    ],
    monitoring: ['SpO₂ + capnography', 'Sedation score (RASS)', 'BP'],
    pearls: [
      'Reverse with flumazenil 0.2 mg q1 min (max 1 mg) — risk of seizures in benzodiazepine-dependent patients.',
      'IV dose 1–2.5 mg titrated; halve in elderly.',
      'Best used in combination with opioid for procedural sedation, but watch for synergistic respiratory depression.',
    ],
  },

  dexmedetomidine: {
    mechanism: 'Highly selective α2-adrenergic agonist (~1600:1 vs α1) — locus-coeruleus mediated sedation that resembles natural sleep. Patient remains rousable; minimal respiratory depression.',
    pharmacokinetics: 'Onset 5–10 min IV. Distribution half-life 6 min, elimination half-life 2 h. Hepatic glucuronidation. Reduce dose in hepatic failure.',
    indications: [
      'ICU sedation (especially mechanical ventilation weaning)',
      'Awake fibreoptic intubation',
      'Procedural sedation (paediatric MRI, awake craniotomy)',
      'Adjunct to GA — reduces opioid requirement, shivering',
      'Withdrawal management (alcohol, opioid)',
    ],
    contraindications: ['Advanced heart block (without pacemaker)', 'Severe cardiovascular instability', 'Hypovolaemia (relative)'],
    sideEffects: [
      'Bradycardia',
      'Hypotension (after initial transient hypertension from peripheral α2B effect)',
      'Dry mouth',
      'Loss-of-airway reflex at high doses',
    ],
    complications: [
      'Profound bradycardia / sinus arrest (especially with vagal stimulation)',
      'Rebound hypertension on abrupt cessation of long infusions',
      'Withdrawal in chronic users',
    ],
    monitoring: ['HR + BP continuously', 'Sedation score'],
    pearls: [
      'Skip the loading dose in haemodynamic borderline — go straight to 0.2–0.7 mcg/kg/h.',
      'Glycopyrrolate is preferred for bradycardia (atropine causes more rebound HTN).',
      'Excellent for "cooperative sedation" of awake fibreoptic intubations.',
    ],
  },

  // ─────────────── VOLATILE AGENTS ───────────────────────────────────────
  sevoflurane: {
    mechanism: 'Halogenated methyl-isopropyl ether. Potentiates GABA-A and glycine, inhibits NMDA, AMPA and nicotinic ACh receptors. Produces unconsciousness, amnesia, immobility, modest analgesia.',
    pharmacokinetics:
      'Blood:gas partition coefficient 0.65 — fast wash-in / wash-out. MAC 2.0 % in adults (higher in children, lower in elderly and with N₂O / opioids). Minimal hepatic metabolism (3 %); a small amount → fluoride (theoretical nephrotoxicity but never clinically observed at modern doses).',
    indications: [
      'Inhalational induction (especially paediatric — pleasant smell, non-pungent)',
      'Maintenance of GA for any procedure',
      'Use in difficult airway induction (e.g. mediastinal mass) — preserves spontaneous ventilation',
    ],
    contraindications: [
      'Personal / family history of malignant hyperthermia',
      'Severe hypovolaemia (relative)',
      'Suspected hepatic dysfunction (rare)',
    ],
    sideEffects: [
      'Dose-dependent hypotension (vasodilation + cardiac depression)',
      'Respiratory depression / Apnea at high MAC',
      'Postoperative nausea & vomiting',
      'Emergence delirium (especially paediatric)',
      'Slight increase in heart rate',
    ],
    complications: [
      'Malignant hyperthermia trigger',
      'Compound A formation with low fresh-gas flows + dry soda lime — keep flows ≥ 2 L/min and avoid Baralyme',
      'Bradycardia / heart block in children with congenital heart disease',
    ],
    monitoring: ['End-tidal sevoflurane %', 'BIS / depth of anaesthesia', 'Train-of-four if paralytic given', 'Temperature (MH risk)'],
    pearls: [
      'Smooth inhalation induction with 8 % in 100 % O₂; reduce to 2–3 % once asleep.',
      'Most popular volatile in modern practice — fast on/off, well-tolerated.',
      'Use lower MAC in elderly (~1.5 %) and during opioid coadministration.',
    ],
  },

  isoflurane: {
    mechanism: 'Halogenated ether — same multi-target mechanism as other volatiles.',
    pharmacokinetics: 'Blood:gas 1.4 — slower onset/offset than sevo/des. MAC 1.15 %. Hepatic metabolism 0.2 % — least metabolised of clinical volatiles.',
    indications: ['Maintenance of GA, particularly long cases where slower offset is acceptable', 'Cost-sensitive practice — cheapest of modern volatiles'],
    contraindications: ['Personal / family history of MH', 'Inhalational induction — pungent, causes breath-holding / coughing'],
    sideEffects: ['Vasodilation + ↓BP', 'Mild ↑HR (less than des)', 'Coronary vasodilation (historical "coronary steal" debate, of limited clinical relevance)', 'Respiratory depression'],
    complications: ['MH trigger', 'Hepatitis (extremely rare, much less than halothane)'],
    monitoring: ['ET-iso %, BIS, train-of-four, temperature'],
    pearls: ['Best volatile when slower wake-up acceptable and cost matters.', 'NEVER use for inhalational induction — pungency triggers laryngospasm.'],
  },

  desflurane: {
    mechanism: 'Halogenated ether with the lowest blood:gas partition coefficient (0.42) of any clinical volatile.',
    pharmacokinetics: 'Fastest wash-in/out of any volatile. MAC 6.0 %. Negligible hepatic metabolism (0.02 %). Boiling point 23 °C — requires heated, pressurised Tec-6 vaporiser.',
    indications: [
      'Long procedures where rapid emergence is desired',
      'Obese patients (limited fat solubility → faster emergence)',
      'Bariatric surgery, neurosurgery (rapid neuro-assessment)',
    ],
    contraindications: ['MH personal / family history', 'Inhalational induction — extremely pungent', 'Use without a Tec-6 vaporiser'],
    sideEffects: [
      'Sympathetic surge with rapid concentration increases → ↑HR / ↑BP',
      'Severe airway irritation if used for induction',
      'Highest greenhouse-gas potency of clinical volatiles',
    ],
    complications: ['MH trigger', 'Coronary ischaemia in CAD with rapid concentration changes', 'Carbon monoxide formation with dry soda lime (rare with modern absorbents)'],
    monitoring: ['ET-des %, BIS, HR/BP — especially during step-up', 'Temperature'],
    pearls: [
      'Increase concentration in 1 % steps to avoid sympathetic surge.',
      'Most environmentally damaging volatile — many institutions are de-prioritising it.',
      'Excellent for bariatric / neurosurgical day cases.',
    ],
  },

  nitrous: {
    mechanism: 'Inorganic gas. Primary anaesthetic action via NMDA antagonism (similar to ketamine); analgesia partly opioid-mediated.',
    pharmacokinetics: 'Blood:gas 0.47 — fast equilibration. MAC 104 % at 1 atm (so cannot deliver surgical anaesthesia alone). Eliminated unchanged via lungs.',
    indications: [
      '50–70 % in O₂ as adjunct to volatile — reduces required MAC of partner agent',
      'Analgesia in labour (Entonox 50/50)',
      'Procedural sedation (dental, paediatric)',
      'Second-gas effect to speed volatile uptake',
    ],
    contraindications: [
      'Closed gas spaces — pneumothorax, bowel obstruction, middle-ear surgery, pneumocephalus, ophthalmic gas-bubble (e.g. SF6)',
      'First trimester pregnancy (theoretical methionine synthase concern)',
      'Vitamin B12 / folate deficiency',
      'Pulmonary hypertension',
    ],
    sideEffects: [
      'Postoperative nausea & vomiting (significant — consider antiemetic)',
      'Diffusion hypoxia at the end of administration (give 100 % O₂ for 3–5 min)',
      'Megaloblastic anaemia, neuropathy (occupational exposure or chronic abuse)',
    ],
    complications: [
      'Tension pneumothorax / bowel rupture / loss of vitreous gas bubble',
      'Methionine synthase inactivation → impaired DNA synthesis with prolonged use',
      'Operating-theatre pollution (scavenging required)',
    ],
    monitoring: ['Inspired FiO₂ (must keep ≥ 30 %)', 'Bowel distension on long cases', 'Diffusion hypoxia (SpO₂) at emergence'],
    pearls: [
      'NEVER use as the sole anaesthetic agent.',
      'Switch off 5 min before extubation in long cases to prevent diffusion hypoxia.',
      'In pneumothorax it can double in 30 min — discontinue immediately if suspected.',
    ],
  },

  // ─────────────── OPIOIDS ───────────────────────────────────────────────
  fentanyl: {
    mechanism: 'Synthetic phenylpiperidine; pure μ-opioid receptor agonist, ~100× more potent than morphine. Produces analgesia, respiratory depression, sedation, miosis, GI hypomotility.',
    pharmacokinetics:
      'Highly lipophilic. Onset IV 1–2 min, peak 5 min, duration after a single dose 30–60 min (redistribution). Context-sensitive half-time rises with infusion. Hepatic CYP3A4 → inactive metabolites.',
    indications: ['Intra-operative analgesia (boluses or infusion)', 'Premedication for blunting laryngoscopy response', 'Procedural sedation', 'Postoperative analgesia (PCA, transdermal patch for chronic pain)', 'Cardiac anaesthesia (high-dose technique, historical)'],
    contraindications: ['Known severe respiratory depression', 'MAOI use within 14 days (relative — risk of serotonin syndrome with some interactions)', 'Severe hepatic failure (relative)'],
    sideEffects: [
      'Respiratory depression — dose-dependent',
      'Bradycardia (vagal)',
      'Chest-wall rigidity with rapid high-dose push (treat with paralytic)',
      'Nausea / vomiting',
      'Pruritus',
      'Constipation (chronic use)',
    ],
    complications: [
      'Apnea — be prepared to ventilate after any induction-dose bolus',
      'Bradyasystole with rapid high-dose administration',
      'Tolerance / opioid-induced hyperalgesia with high-dose infusions (especially remifentanil)',
      'Respiratory arrest in opioid-naïve patient when combined with benzodiazepine',
    ],
    monitoring: ['SpO₂ + capnography', 'Respiratory rate', 'Sedation score', 'Pain score (NRS)'],
    pearls: [
      '1–2 mcg/kg pre-induction blunts the haemodynamic response to laryngoscopy.',
      'Reverse with naloxone 40 mcg titrated — avoid overshooting and triggering withdrawal / pulmonary oedema.',
      'Synergistic with propofol — reduce both doses by ~30 % when combined.',
    ],
  },

  remifentanil: {
    mechanism: 'Ultra-short-acting μ-opioid agonist — esterase-cleavable structure means non-organ-dependent metabolism.',
    pharmacokinetics: 'Onset 1–2 min. Plasma esterase metabolism — context-sensitive half-time stays ~3–6 min regardless of infusion duration. No accumulation in hepatic / renal failure.',
    indications: ['TIVA (combined with propofol)', 'Awake fibreoptic intubation (background infusion)', 'Cardiac / neuro anaesthesia where rapid offset matters', 'Procedural sedation (caution — narrow therapeutic window)'],
    contraindications: ['Allergy to fentanyl class', 'Epidural / intrathecal administration (glycine vehicle is neurotoxic)'],
    sideEffects: [
      'Profound respiratory depression / Apnea',
      'Bradycardia and hypotension (more than other opioids)',
      'Chest-wall rigidity with rapid bolus',
      'Acute opioid-induced hyperalgesia ("remi-hyperalgesia")',
    ],
    complications: ['Severe haemodynamic collapse with rapid bolus', 'Inadequate postoperative analgesia if not bridged with longer-acting opioid', 'Hyperalgesia and chronic post-surgical pain'],
    monitoring: ['Continuous BP (arterial line for cardiac cases)', 'SpO₂ + capnography', 'BIS for TIVA'],
    pearls: [
      'Always plan a transition to a longer-acting analgesic before stopping the infusion.',
      'Run as a true infusion — never bolus undiluted (chest wall rigidity).',
      'Excellent for cases needing rapid neuro-emergence (carotid endarterectomy, awake craniotomy).',
    ],
  },

  morphine: {
    mechanism: 'Phenanthrene μ-opioid agonist. Active metabolite morphine-6-glucuronide (M6G) is more potent than morphine and renally cleared — accumulates in renal failure.',
    pharmacokinetics: 'Onset IV 5–10 min, peak 20–30 min, duration 3–4 h. Hepatic glucuronidation. Half-life 2–3 h.',
    indications: ['Postoperative analgesia (IV, PCA, IM)', 'Acute pulmonary oedema', 'Cancer pain', 'MI analgesia (limited evidence — not first line)'],
    contraindications: ['Severe respiratory disease', 'Acute asthma (histamine release)', 'Renal failure (use alternatives — accumulation of M6G)', 'Biliary surgery (sphincter of Oddi spasm)'],
    sideEffects: ['Histamine release → hypotension, pruritus, bronchospasm', 'Respiratory depression', 'Nausea / vomiting (high incidence)', 'Constipation', 'Urinary retention', 'Sedation'],
    complications: ['Apnea — particularly when combined with benzodiazepines or in elderly', 'Renal accumulation of M6G → prolonged sedation in renal failure', 'Anaphylactoid reaction (histamine, not true allergy)'],
    monitoring: ['SpO₂ + capnography', 'RR', 'Sedation score', 'Pain score'],
    pearls: [
      'Slow IV push 1–2 mg q2–3 min until pain controlled — avoid bolus histamine surge.',
      'Use hydromorphone or fentanyl in renal failure.',
      'Naloxone reverses, but dose-titrate to avoid acute pain crisis.',
    ],
  },

  hydromorphone: {
    mechanism: 'Semi-synthetic phenanthrene μ-agonist; ~5–7× potency of morphine.',
    pharmacokinetics: 'Onset 5 min, peak 15–30 min, duration 3–4 h. Hepatic glucuronidation; metabolites are inactive — better tolerated than morphine in renal failure.',
    indications: ['Postoperative analgesia', 'Cancer pain', 'Chronic non-cancer pain (specialist setting)', 'Renal failure pain (preferred over morphine)'],
    contraindications: ['Same μ-opioid class — severe respiratory depression, paralytic ileus, acute asthma'],
    sideEffects: ['Less histamine release than morphine but otherwise similar opioid profile'],
    complications: ['Respiratory depression', 'Severe constipation', 'Tolerance / dependence with chronic use'],
    monitoring: ['Same as other opioids'],
    pearls: ['Useful when histamine release on morphine is problematic.', 'PCA dose typically 0.2 mg, lockout 6–10 min.'],
  },

  // ─────────────── PARALYTICS ────────────────────────────────────────────
  rocuronium: {
    mechanism: 'Aminosteroid non-depolarising NMB — competitive antagonist at post-junctional nicotinic ACh receptors.',
    pharmacokinetics: 'Onset 60–90 s at 0.6 mg/kg, 45–60 s at 1.2 mg/kg (RSI dose). Duration 30–60 min depending on dose. Hepatic + renal elimination.',
    indications: ['Tracheal intubation (alternative to succinylcholine, especially in suxamethonium contraindications)', 'Maintenance paralysis during surgery', 'RSI when sux contraindicated (1.0–1.2 mg/kg with sugammadex on standby)'],
    contraindications: ['Allergy to aminosteroid NMBs (rare)', 'Without ability to monitor TOF and reverse'],
    sideEffects: [
      'Mild tachycardia (vagolytic effect at high dose)',
      'Pain on injection (acid pH)',
      'Prolonged action in hepatic / renal failure',
    ],
    complications: [
      'Anaphylaxis — leading cause of intra-operative anaphylaxis in many countries',
      'Prolonged paralysis if not reversed (especially with hepatic failure)',
      'Awareness if anaesthetic depth is inadequate while paralysed',
    ],
    monitoring: ['Train-of-four — confirm TOF count and ratio before extubation', 'BIS / depth of anaesthesia (mandatory when paralysed)'],
    pearls: [
      '1.2 mg/kg gives intubating conditions in 45–60 s — sugammadex can reverse even a profound block.',
      'Always have a plan for reversal before pushing — sugammadex 16 mg/kg for emergency reversal.',
    ],
  },

  succinylcholine: {
    mechanism: 'Depolarising NMB — agonist at post-junctional nicotinic receptors that resists rapid hydrolysis. Persistent depolarisation → flaccid paralysis after initial fasciculations.',
    pharmacokinetics: 'Onset 30–45 s. Plasma cholinesterase hydrolysis → succinic acid + choline. Duration 5–10 min normally; prolonged with low / atypical pseudocholinesterase (suxamethonium Apnea, 1:3500 homozygous).',
    indications: ['RSI when fastest possible block is needed (full-stomach, eclampsia, airway emergency)', 'Treatment of laryngospasm refractory to jaw-thrust + CPAP', 'Brief procedures requiring profound paralysis (ECT, joint reduction)'],
    contraindications: [
      'Burns > 24 h old',
      'Massive trauma / crush injury > 24 h',
      'Spinal cord injury / chronic immobilisation > 48 h',
      'Severe hyperkalaemia (any cause)',
      'Personal / family history of MH',
      'Pseudocholinesterase deficiency',
      'Muscular dystrophy / rhabdomyolysis-prone myopathies',
      'Open globe injury (relative — modern data are less alarming)',
    ],
    sideEffects: [
      'Fasciculations (post-op myalgia)',
      'Rise in serum K⁺ ~0.5 mEq/L',
      'Bradycardia (especially in children, repeat doses)',
      'Increased intra-ocular, intra-cranial, intra-gastric pressures',
      'Trismus / masseter spasm — may herald MH',
    ],
    complications: [
      'Hyperkalaemic cardiac arrest in upregulated-receptor states (burns, paralysis, denervation, prolonged immobility) — K⁺ can rise 5–10 mEq/L',
      'Malignant hyperthermia trigger (in genetically susceptible)',
      'Suxamethonium Apnea (4–8 h paralysis until enzymes recover)',
      'Anaphylaxis',
    ],
    monitoring: ['TOF (depolarising pattern: no fade)', 'ETCO₂ for early MH detection', 'K⁺ if at risk'],
    pearls: [
      'Reduce dose to 1 mg/kg or use rocuronium when in doubt about hyperkalaemia risk.',
      'Treat hyperK⁺ arrest IMMEDIATELY: calcium chloride + insulin/D50 + bicarbonate + epinephrine.',
      'Co-administer atropine in children to prevent bradycardia.',
    ],
  },

  vecuronium: {
    mechanism: 'Aminosteroid non-depolarising NMB.',
    pharmacokinetics: 'Onset 3 min. Duration 30–45 min. Hepatic + biliary elimination; mildly prolonged in renal failure (active metabolite 3-hydroxy-vecuronium).',
    indications: ['Maintenance paralysis', 'When cardiovascular stability is critical (no CV side-effects)', 'RSI alternative (slower than roc)'],
    contraindications: ['Same as other NMBs'],
    sideEffects: ['Minimal CV effects', 'Prolonged action with hepatic failure', 'Reconstitution required'],
    complications: ['Prolonged paralysis in ICU patients on long infusion', 'Anaphylaxis (rare, less than roc)'],
    monitoring: ['TOF', 'BIS'],
    pearls: ['Best when cardiovascular stability > onset speed.', 'Reconstitute carefully — preservative-free water for ICU infusion.'],
  },

  cisatracurium: {
    mechanism: 'Benzylisoquinoline non-depolarising NMB. R-cis-R-cis isomer of atracurium with less histamine release.',
    pharmacokinetics: 'Onset 3–5 min, duration 30–45 min. Hofmann elimination (spontaneous, organ-independent) + ester hydrolysis. Drug of choice in hepatic + renal failure.',
    indications: ['Maintenance paralysis in renal / hepatic failure', 'ICU paralysis (long infusion)', 'Patient with multi-organ failure'],
    contraindications: ['Same as other NMBs'],
    sideEffects: ['Minimal histamine release at clinical doses', 'No significant CV effect', 'Slow onset'],
    complications: ['Laudanosine accumulation (CNS-stimulant) with very long infusions'],
    monitoring: ['TOF — esp. for ICU long infusions; aim for 1–2 twitches', 'BIS'],
    pearls: ['Workhorse for organ-failure patients.', 'Store refrigerated (2–8 °C); once removed to room temperature use within 21 days — potency degrades by Hofmann elimination.'],
  },

  // ─────────────── REVERSALS ─────────────────────────────────────────────
  sugammadex: {
    mechanism: 'Modified γ-cyclodextrin that encapsulates rocuronium / vecuronium 1:1 → renally excreted as inactive complex.',
    pharmacokinetics: 'Onset 1–3 min. Renally excreted as roc-cyclodextrin complex.',
    indications: ['Reversal of rocuronium / vecuronium block (any depth — TOF 0 → 4 in minutes)', 'Emergency "can\'t intubate" rescue (16 mg/kg)', 'Reversal in patients where neostigmine + glycopyrrolate is contraindicated'],
    contraindications: ['Severe renal failure (eGFR < 30) — relative; complex still cleared but slowly', 'Allergy to sugammadex (rare)'],
    sideEffects: ['Hypersensitivity / anaphylaxis (1:5000)', 'Bradycardia', 'Nausea'],
    complications: [
      'Recurarisation if dose inadequate for depth of block',
      'Reduced efficacy of hormonal contraceptives for 7 days post-dose',
      'Inability to reuse roc/vec for ~24 h post-reversal',
      'Severe anaphylaxis',
    ],
    monitoring: ['TOF — confirm 4 twitches with ratio > 0.9 before extubation', 'BP / HR'],
    pearls: [
      'Dose by depth: 2 mg/kg if TOF ≥ 2; 4 mg/kg if 1–2 PTC; 16 mg/kg for emergency rescue.',
      'Counsel female patients on contraception.',
      'No need for an antimuscarinic — a major advantage over neostigmine.',
    ],
  },

  neostigmine: {
    mechanism: 'Quaternary anticholinesterase. Inhibits acetylcholinesterase → ↑ACh at NMJ outcompetes nondepolariser. Also raises ACh at muscarinic receptors → bradycardia, salivation, bronchospasm.',
    pharmacokinetics: 'Onset 5–10 min, peak 10 min. Hepatic + renal elimination.',
    indications: ['Reversal of nondepolarising NMB once TOF count ≥ 2', 'Treatment of post-op urinary retention / ileus (low-dose)', 'Myasthenia gravis treatment'],
    contraindications: ['Mechanical bowel obstruction', 'Mechanical urinary outflow obstruction', 'Reversal at very deep block (TOF 0) — ineffective'],
    sideEffects: ['Bradycardia', 'Bronchoconstriction', 'Increased GI / urinary motility', 'Salivation, lacrimation', 'Miosis'],
    complications: [
      'Profound bradycardia / asystole if antimuscarinic not co-administered',
      'Bronchospasm in asthmatic',
      'Anastomotic leak (theoretical — increased GI tone)',
      'Cholinergic crisis with overdose',
    ],
    monitoring: ['HR (give glyco / atropine first)', 'TOF — confirm reversal before extubation'],
    pearls: [
      'Always give glycopyrrolate 0.2 mg per 1 mg neostigmine OR atropine 0.6 mg per 2.5 mg neostigmine.',
      'Cannot reverse profound block — wait for TOF ≥ 2 first or use sugammadex.',
      'Standard dose 40–70 mcg/kg, max 5 mg.',
    ],
  },

  glycopyrrolate: {
    mechanism: 'Quaternary antimuscarinic — does not cross blood-brain barrier. Blocks vagal effects of neostigmine.',
    pharmacokinetics: 'Onset 1 min IV, peak 5 min, duration 2–4 h. Renal excretion.',
    indications: ['Co-administration with neostigmine for NMB reversal', 'Antisialagogue for awake fibreoptic intubation', 'Reduce vagal-mediated bradycardia (paediatric)'],
    contraindications: ['Narrow-angle glaucoma', 'Tachyarrhythmia', 'Toxic megacolon'],
    sideEffects: ['Tachycardia', 'Dry mouth', 'Mydriasis', 'Urinary retention', 'Constipation'],
    complications: ['Severe tachycardia with thyrotoxicosis / phaeochromocytoma'],
    pearls: ['No CNS effects (unlike atropine) — preferred for vagolysis in elderly.', 'Standard pairing: 0.2 mg per 1 mg neostigmine.'],
  },

  naloxone: {
    mechanism: 'Pure competitive μ-opioid antagonist (also δ, κ).',
    pharmacokinetics: 'Onset IV 1–2 min, duration 30–90 min — shorter than most opioids → resedation possible.',
    indications: ['Reversal of opioid-induced respiratory depression', 'Diagnostic/treatment trial in coma of unknown cause', 'Postoperative pruritus from neuraxial opioids (low-dose infusion)'],
    contraindications: ['Known hypersensitivity (very rare)'],
    sideEffects: ['Acute opioid withdrawal (sympathetic surge — HTN, tachycardia, agitation)', 'Pulmonary oedema', 'Re-emergence of pain'],
    complications: ['Severe pain crisis / catecholamine surge → MI / stroke / pulmonary oedema', 'Re-narcotisation when naloxone wears off (especially long-acting opioids — methadone, sustained-release)', 'Withdrawal seizures in opioid-dependent patients'],
    monitoring: ['Continuous SpO₂ / RR / HR / BP for at least 2 h post-reversal', 'Repeated dosing or infusion may be needed'],
    pearls: [
      'Titrate slowly: 40 mcg q1–2 min until adequate respiration — DON\'T snow-plow with 0.4 mg if possible.',
      'IM 0.4 mg or intranasal 4 mg in community overdose.',
      'Plan for repeat dosing — naloxone is shorter-acting than most opioids.',
    ],
  },

  flumazenil: {
    mechanism: 'Competitive benzodiazepine antagonist at the GABA-A receptor.',
    pharmacokinetics: 'Onset 1–2 min. Duration 30–60 min — shorter than most benzodiazepines → resedation common.',
    indications: ['Reversal of benzodiazepine-induced sedation post-procedure', 'Suspected benzodiazepine overdose (cautious)'],
    contraindications: ['Long-term benzodiazepine use — risk of withdrawal seizures', 'Mixed overdose with proconvulsants (TCA, cocaine)', 'Seizure disorder controlled with benzodiazepines'],
    sideEffects: ['Withdrawal seizures', 'Anxiety, agitation', 'Nausea / vomiting'],
    complications: ['Refractory seizures in benzodiazepine-dependent patients', 'Re-sedation when flumazenil wears off'],
    monitoring: ['Sedation level 2 h after dose', 'Seizure precautions'],
    pearls: ['Use sparingly — benzodiazepine sedation usually best managed with airway support and observation rather than reversal.'],
  },

  // ─────────────── VASOPRESSORS / INOTROPES ──────────────────────────────
  ephedrine: {
    mechanism: 'Indirect + direct sympathomimetic. Releases endogenous noradrenaline (indirect) plus weak α/β agonism. Tachyphylaxis with repeated doses (depleted stores).',
    pharmacokinetics: 'Onset 1 min, duration 10–60 min. Renal excretion (largely unchanged).',
    indications: ['Brief hypotension during induction / spinal anaesthesia', 'Bradycardia with hypotension'],
    contraindications: ['Severe coronary artery disease', 'Phaeochromocytoma', 'MAOI use within 14 days', 'Hyperthyroidism'],
    sideEffects: ['Tachycardia', 'Hypertension if overdosed', 'Tachyphylaxis', 'Anxiety / tremor'],
    complications: ['MI in patients with CAD', 'Severe HTN crisis with MAOI'],
    monitoring: ['Continuous BP', 'HR'],
    pearls: ['First-line for hypotension + bradycardia (e.g. post-spinal, vagal).', '5–10 mg IV bolus, repeat q5–10 min PRN.', 'If tachyphylaxis develops, switch to phenylephrine or noradrenaline.'],
  },

  phenylephrine: {
    mechanism: 'Pure α1-adrenergic agonist → arteriolar vasoconstriction. Reflex bradycardia.',
    pharmacokinetics: 'Onset 30 s, duration 5–10 min. MAO + COMT metabolism.',
    indications: ['Hypotension with tachycardia (where tachycardia must not be worsened)', 'Spinal-induced hypotension', 'Maintenance BP during AS / HOCM', 'Mucosal vasoconstriction (nasal intubation)'],
    contraindications: ['Severe peripheral vascular disease', 'Untreated hyperthyroidism'],
    sideEffects: ['Reflex bradycardia', 'Reduced cardiac output (especially in patients with low EF)', 'Peripheral / mesenteric vasoconstriction with prolonged use'],
    complications: ['End-organ ischaemia (digit / mesenteric / renal) with high-dose infusion', 'Severe HTN'],
    monitoring: ['Continuous BP (arterial line for infusion)', 'Cardiac output if low-EF patient'],
    pearls: ['50–100 mcg IV bolus or 0.5–2 mcg/kg/min infusion.', 'Pair with anticholinergic if reflex bradycardia is problematic.', 'Infusion of choice for obstetric spinal hypotension.'],
  },

  epinephrine: {
    mechanism: 'Endogenous catecholamine. Dose-dependent: low dose (< 0.05 mcg/kg/min) β-effects predominate (↑HR, ↑contractility, vasodilation skeletal muscle); higher doses bring α-vasoconstriction.',
    pharmacokinetics: 'Onset seconds. Plasma half-life ~2 min (MAO/COMT). Continuous infusion needed for sustained effect.',
    indications: [
      'Cardiac arrest (1 mg q3–5 min in ACLS)',
      'Anaphylaxis (FIRST line — 10–100 mcg IV / 0.3–0.5 mg IM)',
      'Severe asthma / bronchospasm refractory to bronchodilators',
      'Symptomatic bradycardia',
      'Septic / cardiogenic shock (infusion)',
      'Local anaesthetic adjuvant (1:200 000 — prolong block, reduce LA absorption)',
    ],
    contraindications: ['NONE in arrest or anaphylaxis (life-saving)', 'Halothane anaesthesia (relative — sensitises myocardium)', 'Phaeochromocytoma'],
    sideEffects: ['Tachycardia, hypertension', 'Arrhythmias (atrial / ventricular)', 'Hyperglycaemia', 'Lactic acidosis with high-dose infusion', 'Anxiety, tremor'],
    complications: [
      'Myocardial ischaemia / arrhythmia',
      'Pulmonary oedema with extreme HTN',
      'Severe digital ischaemia if peripheral infiltrate (dilute and treat with phentolamine or topical nitroglycerin)',
    ],
    monitoring: ['ECG', 'Continuous BP (arterial line for infusion)', 'Lactate'],
    pearls: [
      'Anaphylaxis: 10–100 mcg IV titrated, OR 0.3–0.5 mg IM lateral thigh.',
      'Cardiac arrest: 1 mg IV/IO q3–5 min.',
      'Push-dose (10 mcg/mL) for transient hypotension in extremis.',
      'Always run through a central line for infusions — extravasation causes necrosis.',
    ],
  },

  norepinephrine: {
    mechanism: 'Endogenous catecholamine — predominantly α1, with modest β1. Potent vasoconstrictor with mild inotropy.',
    pharmacokinetics: 'Onset seconds, half-life ~2 min. Continuous infusion required.',
    indications: ['Septic shock (FIRST-line vasopressor)', 'Vasodilatory hypotension under GA', 'Cardiogenic shock with low SVR'],
    contraindications: ['Mesenteric / peripheral thrombosis (relative)'],
    sideEffects: ['Reflex bradycardia (in volume-replete patient)', 'Peripheral / mesenteric ischaemia', 'Tissue necrosis with extravasation'],
    complications: ['Limb / mesenteric / renal ischaemia at high doses', 'Severe HTN if dose error'],
    monitoring: ['Arterial line BP', 'Lactate / CO if cardiogenic context', 'Urine output'],
    pearls: ['Run via CVC ideally; dilute peripheral concentration acceptable for short-term while CVC sited.', '0.05–1 mcg/kg/min titrated to MAP ≥ 65.', 'Add vasopressin 0.03 U/min as catecholamine-sparing in refractory shock.'],
  },

  vasopressin: {
    mechanism: 'Endogenous hormone. V1 receptor → vasoconstriction (independent of catecholamine pathway). V2 → renal water retention.',
    pharmacokinetics: 'Half-life 10–35 min. Hepatic / renal metabolism.',
    indications: ['Septic shock — adjunct to noradrenaline', 'Cardiac arrest (alternative to second epinephrine, evidence weak)', 'Diabetes insipidus', 'Vasoplegia post-cardiopulmonary bypass'],
    contraindications: ['Coronary insufficiency (unopposed coronary vasoconstriction)', 'Severe heart failure'],
    sideEffects: ['Mesenteric / peripheral vasoconstriction', 'Hyponatraemia (V2 effect)', 'Bradycardia', 'Coronary vasospasm'],
    complications: ['Mesenteric ischaemia', 'Skin necrosis with extravasation', 'Acute MI with high doses'],
    monitoring: ['Sodium', 'Mesenteric perfusion (lactate, abdominal exam)'],
    pearls: ['0.01–0.04 U/min as fixed infusion in septic shock — do not titrate above 0.04.', 'Useful when catecholamine doses are escalating without effect.'],
  },

  atropine: {
    mechanism: 'Tertiary antimuscarinic — crosses blood-brain barrier. Blocks M1–M5 receptors.',
    pharmacokinetics: 'Onset 1 min IV. Duration 30 min – 2 h. Hepatic + renal elimination.',
    indications: ['Symptomatic bradycardia (0.5–1 mg IV)', 'Vagal reflex prophylaxis (paediatric, ophthalmic)', 'Organophosphate poisoning (large doses)', 'Antisialagogue (less preferred than glyco)'],
    contraindications: ['Narrow-angle glaucoma', 'Tachyarrhythmia', 'Toxic megacolon', 'Myasthenia gravis (relative)'],
    sideEffects: ['Tachycardia', 'Dry mouth', 'Mydriasis', 'Urinary retention', 'Confusion (especially in elderly — central anticholinergic syndrome)'],
    complications: ['Paradoxical bradycardia at sub-therapeutic doses (< 0.5 mg)', 'Severe central anticholinergic toxicity in elderly'],
    monitoring: ['HR', 'Mental status (elderly)'],
    pearls: ['Minimum dose 0.5 mg in adults to avoid paradoxical bradycardia.', '20 mcg/kg in children (do not under-dose — risk of paradoxical bradycardia).'],
  },

  dopamine: {
    mechanism: 'Catecholamine precursor. Dose-dependent receptor binding: low (1–3 mcg/kg/min) DA1; mid (3–10) β1; high (10–20) α1.',
    pharmacokinetics: 'Half-life 2 min. Continuous infusion only.',
    indications: ['Cardiogenic shock with bradycardia', 'Symptomatic bradycardia unresponsive to atropine', '"Renal-dose" dopamine — historical, no benefit, abandoned'],
    contraindications: ['Phaeochromocytoma', 'Tachyarrhythmia'],
    sideEffects: ['Tachycardia (more than noradrenaline)', 'Arrhythmia', 'Nausea / vomiting'],
    complications: ['Increased mortality vs. noradrenaline in septic shock — no longer first-line', 'Severe HTN'],
    monitoring: ['ECG', 'Arterial BP'],
    pearls: ['Largely replaced by noradrenaline + dobutamine in modern practice.', 'Useful only in selected bradycardic shock.'],
  },

  // ─────────────── ANTIARRHYTHMICS ───────────────────────────────────────
  adenosine: {
    mechanism: 'Endogenous nucleoside. Activates A1 receptors at AV node → transient AV block (3–10 s).',
    pharmacokinetics: 'Half-life < 10 s — must be given as a RAPID push followed by 20 mL flush, ideally through a proximal line.',
    indications: ['Termination of stable narrow-complex SVT (re-entrant via AV node)', 'Diagnostic — unmask underlying flutter / atrial tachycardia'],
    contraindications: ['Heart block (without pacemaker)', 'Severe asthma / COPD (theoretical bronchospasm)', 'WPW with atrial fibrillation (can precipitate VF — block AV node, conducts via accessory pathway)'],
    sideEffects: ['Transient asystole / bradycardia (3–10 s — patient feels "doom")', 'Flushing', 'Chest pressure', 'Bronchospasm'],
    complications: ['Sustained bradycardia / asystole', 'Bronchospasm in asthma', 'VF in WPW + AF'],
    monitoring: ['Continuous ECG (record the strip — diagnostic)', 'Defibrillator at bedside'],
    pearls: ['6 mg first, 12 mg second/third dose. RAPID push + flush.', 'Warn the patient — the brief sensation of impending death is alarming.', 'Halve dose in heart-transplant patients (denervated heart is hyper-sensitive).'],
  },

  amiodarone: {
    mechanism: 'Multiclass antiarrhythmic: class III (K⁺ channel block — prolongs APD), with class I, II and IV effects.',
    pharmacokinetics: 'Loading dose required. Half-life 25–110 days. Hepatic CYP3A4 metabolism. Highly lipid-soluble — accumulates in fat, lung, liver, thyroid.',
    indications: ['Refractory VF / pulseless VT in cardiac arrest (300 mg IV bolus)', 'Stable VT, AF / flutter rate or rhythm control', 'Prophylaxis of post-cardiotomy AF'],
    contraindications: ['Severe SA / AV node disease without pacemaker', 'Iodine / amiodarone hypersensitivity', 'Pregnancy, lactation'],
    sideEffects: [
      'Hypotension (especially with bolus — give slowly when possible)',
      'Bradycardia',
      'Pulmonary fibrosis (chronic)',
      'Thyroid dysfunction (hyper or hypo)',
      'Corneal microdeposits (visual halos)',
      'Hepatotoxicity',
      'Photosensitivity, blue-grey skin discolouration',
    ],
    complications: ['Pulmonary toxicity / ARDS', 'Severe hypotension with rapid bolus', 'Pro-arrhythmic (torsades — though less than other class III)'],
    monitoring: ['Thyroid function, LFTs, CXR baseline + periodic for chronic use', 'BP during bolus'],
    pearls: ['Cardiac arrest: 300 mg IV bolus, then 150 mg.', 'Stable VT: 150 mg over 10 min.', 'Long half-life means effects (and toxicity) persist months after stopping.'],
  },

  lidocaine: {
    mechanism: 'Class Ib antiarrhythmic — blocks fast Na⁺ channels (preferentially in ischaemic / depolarised tissue). Local anaesthetic by the same mechanism on peripheral nerves.',
    pharmacokinetics: 'IV onset 45–90 s, half-life 1.5–2 h. Hepatic CYP1A2 / CYP3A4. Reduce dose with hepatic failure / heart failure (reduced clearance).',
    indications: ['Ventricular arrhythmias (alternative to amiodarone in cardiac arrest)', 'Local anaesthesia (1–2 % infiltration, max 4.5 mg/kg or 7 with epi)', 'Blunting laryngoscopy response (1.5 mg/kg IV pre-laryngoscopy)', 'Adjunct in awake fibreoptic intubation'],
    contraindications: ['Severe SA / AV node disease', 'Hypersensitivity to amide LAs (rare)'],
    sideEffects: ['Perioral numbness, metallic taste (early LAST)', 'Drowsiness, confusion', 'Tinnitus', 'Hypotension'],
    complications: ['LAST (Local Anaesthetic Systemic Toxicity) — seizures progressing to cardiac arrest', 'AV block', 'Methaemoglobinaemia (with very high doses)'],
    monitoring: ['ECG', 'Mental status'],
    pearls: [
      'Max safe dose: 4.5 mg/kg plain, 7 mg/kg with epinephrine.',
      'IV: 1–1.5 mg/kg bolus, then 1–4 mg/min infusion.',
      'For laryngoscopy: 1.5 mg/kg IV 90 s before — also reduces propofol injection pain.',
      'LAST treatment: STOP injection, 100 % O₂, secure airway, treat seizures with benzodiazepine, give Intralipid 20 % 1.5 mL/kg bolus + infusion.',
    ],
  },

  esmolol: {
    mechanism: 'Ultra-short-acting cardioselective β1 blocker.',
    pharmacokinetics: 'Onset 1 min, half-life 9 min — RBC-esterase metabolism, organ-independent. Effects gone in 10–20 min after stopping.',
    indications: ['Acute control of supraventricular tachyarrhythmia (rate control)', 'Hypertensive emergencies', 'Aortic dissection (β-block before vasodilator)', 'Blunt sympathetic response to laryngoscopy'],
    contraindications: ['Severe asthma (relative — β1-selective at low doses)', 'Decompensated heart failure', 'Heart block (without pacemaker)', 'Severe bradycardia', 'Cocaine intoxication (unopposed α-effect)'],
    sideEffects: ['Bradycardia', 'Hypotension', 'Bronchospasm (less than non-selective)', 'Heart failure exacerbation'],
    complications: ['Cardiogenic shock if severe LV dysfunction', 'Bronchospasm in asthmatic'],
    monitoring: ['Continuous ECG, BP'],
    pearls: ['Bolus 0.5 mg/kg over 1 min, then 50–200 mcg/kg/min.', 'Best β-blocker when you want a "test dose" — gone in minutes if poorly tolerated.'],
  },

  labetalol: {
    mechanism: 'Combined α1 and β-blocker (non-selective β + α1, ratio ~1:7 IV).',
    pharmacokinetics: 'Onset 5 min IV. Half-life 5 h. Hepatic glucuronidation.',
    indications: ['Hypertensive urgency / emergency (especially in pregnancy — drug of choice)', 'Aortic dissection', 'Phaeochromocytoma — only AFTER full α-blockade'],
    contraindications: ['Severe bradycardia', 'Heart block', 'Severe asthma', 'Decompensated heart failure'],
    sideEffects: ['Bradycardia', 'Orthostatic hypotension', 'Bronchospasm', 'Scalp tingling'],
    complications: ['Acute heart failure', 'Severe bradyhypotension'],
    monitoring: ['Continuous BP, ECG'],
    pearls: ['5–20 mg IV bolus q10 min (max 300 mg) or 0.5–2 mg/min infusion.', 'First-line in pre-eclampsia hypertensive crisis.'],
  },

  magnesium: {
    mechanism: 'Endogenous cation. Multiple effects: NMDA antagonism, Ca²⁺ channel blockade, smooth muscle relaxation, antiarrhythmic (especially torsades).',
    pharmacokinetics: 'Renally cleared. Therapeutic level for eclampsia 4–7 mg/dL.',
    indications: ['Torsades de pointes (2 g IV)', 'Severe acute asthma (2 g over 20 min)', 'Eclampsia / pre-eclampsia (4 g loading + 1 g/h)', 'Hypomagnesaemia + arrhythmia'],
    contraindications: ['Severe renal failure (relative — accumulates)', 'Heart block'],
    sideEffects: ['Flushing, warmth on infusion', 'Hypotension', 'Reduced deep-tendon reflexes (early toxicity)', 'Bradycardia'],
    complications: ['Respiratory paralysis (level > 12 mg/dL)', 'Cardiac arrest (level > 15 mg/dL)', 'Hypotension with rapid bolus', 'Potentiates non-depolarising NMBs'],
    monitoring: ['Patellar reflex, RR, urine output', 'Mg level if prolonged'],
    pearls: ['Antidote for toxicity = calcium gluconate 1 g IV.', 'For torsades: 2 g IV over 1–2 min, regardless of magnesium level.', 'Reduces NMB requirement by 25–50 %.'],
  },

  // ─────────────── BRONCHODILATORS ───────────────────────────────────────
  albuterol: {
    mechanism: 'β2-selective adrenergic agonist → bronchial smooth muscle relaxation. Some β1 cross-over at high doses.',
    pharmacokinetics: 'Onset 5 min nebulised. Duration 3–6 h.',
    indications: ['Acute bronchospasm — asthma, COPD exacerbation, intra-operative wheeze', 'Hyperkalaemia (drives K⁺ intracellularly)'],
    contraindications: ['Tachyarrhythmia (relative)', 'Hypokalaemia (will worsen)'],
    sideEffects: ['Tremor', 'Tachycardia', 'Hypokalaemia', 'Hyperglycaemia', 'Lactic acidosis with overuse'],
    complications: ['Severe tachyarrhythmia', 'Paradoxical bronchospasm (rare)', 'Hypokalaemia → arrhythmia'],
    monitoring: ['HR', 'K⁺ if repeated dosing', 'PIP / wheeze'],
    pearls: ['Intra-op delivered via in-line MDI through ETT (8–10 puffs to overcome circuit losses) or nebuliser.', 'Continuous nebulisation (10–15 mg/h) for severe asthma.'],
  },

  ipratropium: {
    mechanism: 'Quaternary antimuscarinic — bronchial smooth-muscle relaxation via M3 blockade. Synergistic with β2 agonists.',
    pharmacokinetics: 'Onset 15 min, peak 1–2 h. Minimal systemic absorption.',
    indications: ['COPD exacerbation (more effective than in pure asthma)', 'Adjunct to albuterol in severe asthma'],
    contraindications: ['Glaucoma (avoid contact with eyes)'],
    sideEffects: ['Dry mouth', 'Cough', 'Headache'],
    complications: ['Acute angle-closure glaucoma (eye exposure)', 'Urinary retention'],
    pearls: ['Combine with albuterol for additive bronchodilation.', 'Slower onset than albuterol — start it but don\'t wait for it.'],
  },

  hydrocortisone: {
    mechanism: 'Glucocorticoid + mineralocorticoid activity. Reduces airway inflammation, potentiates β-receptor responsiveness.',
    pharmacokinetics: 'Peak effect 4–6 h. Duration 8–12 h.',
    indications: ['Severe asthma / status asthmaticus', 'Adrenal insufficiency / Addisonian crisis', 'Anaphylaxis (after epinephrine)', 'Stress-dose steroid for chronic users'],
    contraindications: ['Systemic fungal infection', 'Live vaccine (relative)'],
    sideEffects: ['Hyperglycaemia', 'Sodium retention / oedema', 'Hypokalaemia', 'Mood changes', 'Immunosuppression with prolonged use'],
    complications: ['Adrenal suppression with prolonged dosing', 'Avascular necrosis (rare with single doses)'],
    pearls: ['100 mg IV q6 h for asthma exacerbation.', 'Single peri-operative dose for chronic-steroid patient prevents Addisonian crisis.'],
  },

  // ─────────────── EMERGENCY ─────────────────────────────────────────────
  dantrolene: {
    mechanism: 'Inhibits Ca²⁺ release from skeletal-muscle sarcoplasmic reticulum (RyR1 receptor) — interrupts the metabolic runaway in MH.',
    pharmacokinetics: 'Half-life 9 h. Hepatic metabolism. New formulation (Ryanodex) = 250 mg/vial vs. 20 mg in older Dantrium.',
    indications: ['Malignant Hyperthermia (FIRST-line specific therapy)', 'Neuroleptic Malignant Syndrome', 'Severe MDMA / serotonin-syndrome hyperthermia (case reports)'],
    contraindications: ['NONE in true MH — life-saving'],
    sideEffects: ['Muscle weakness (can prolong NMB recovery)', 'Phlebitis at infusion site', 'Hepatotoxicity (chronic oral use)', 'GI symptoms'],
    complications: ['Severe muscle weakness → respiratory compromise after MH', 'Hyperkalaemia from continued muscle breakdown until controlled'],
    monitoring: ['ETCO₂, core temperature, K⁺, CK, urine for myoglobin'],
    pearls: [
      'Initial dose 2.5 mg/kg IV, repeat q5–10 min until ETCO₂ falls and rigidity resolves; max 10 mg/kg.',
      'Continue 1 mg/kg q6 h × 24 h to prevent recrudescence.',
      'Old Dantrium needs 60 mL water per vial — use Ryanodex (5 mL/vial) when available — minutes saved matter.',
      'CALL the MH hotline — multidisciplinary support during/after.',
    ],
  },

  intralipid: {
    mechanism: 'Lipid emulsion that creates a "lipid sink" — scavenges lipophilic local anaesthetic from the bloodstream and from cardiac tissue.',
    pharmacokinetics: 'Onset within minutes. Cleared by reticuloendothelial system.',
    indications: ['Local Anaesthetic Systemic Toxicity (LAST) — refractory hypotension or cardiac arrest', 'Limited evidence for other lipophilic-drug overdoses (e.g. bupivacaine, verapamil)'],
    contraindications: ['Egg allergy (theoretical)', 'Disorders of fat metabolism'],
    sideEffects: ['Nausea / vomiting', 'Hypertriglyceridaemia', 'Pancreatitis (rare)', 'Interferes with some lab assays'],
    complications: ['Acute pancreatitis with massive doses', 'Allergic reaction to lipid components', 'May interfere with extracorporeal circuits'],
    monitoring: ['Triglycerides, lipase, BP, ECG'],
    pearls: ['LAST: 1.5 mL/kg IV bolus over 1 min, then 0.25 mL/kg/min infusion. Repeat bolus q5 min PRN. Max ~10 mL/kg in 30 min.', 'Add to standard ACLS — lipid is in addition to, not replacement for, CPR / epinephrine.', 'Avoid propofol as a lipid source — too dilute and causes more cardiac depression.'],
  },

  calcium_chloride: {
    mechanism: 'Calcium ion replacement — stabilises cardiac myocyte membrane (raises threshold potential), enhances contractility, antagonises hyperK⁺ membrane effect.',
    pharmacokinetics: 'Onset seconds. Duration 10–15 min.',
    indications: ['Hyperkalaemic cardiac toxicity (peaked T-waves, widened QRS, sine wave)', 'Hypocalcaemia / massive transfusion (citrate chelation)', 'Calcium-channel-blocker overdose', 'Hypermagnesaemia toxicity'],
    contraindications: ['Digoxin toxicity (relative — "stone heart" theory; modern data more reassuring)', 'Hypercalcaemia'],
    sideEffects: ['Phlebitis / extravasation necrosis (PREFER central line)', 'Bradycardia / cardiac arrest with rapid push', 'Vasodilation / hypotension'],
    complications: ['Severe tissue necrosis with extravasation', 'Cardiac arrest with rapid push'],
    monitoring: ['ECG (look for QRS narrowing in hyperK⁺)', 'Ionised Ca²⁺'],
    pearls: ['CaCl₂ 1 g = 13.6 mEq Ca²⁺; calcium gluconate 1 g = only 4.6 mEq — CaCl₂ is 3× more potent.', 'Push slowly through a CVC ideally; if peripheral, dilute and watch the site like a hawk.', 'Doesn\'t lower K⁺ — use insulin/D50 + bicarbonate + albuterol for that.'],
  },

  sodium_bicarb: {
    mechanism: 'Buffer base — H⁺ + HCO₃⁻ → H₂CO₃ → CO₂ + H₂O (respiratory elimination required).',
    pharmacokinetics: 'Onset minutes. Renal / respiratory clearance of products.',
    indications: ['Severe metabolic acidosis (pH < 7.1) with haemodynamic compromise', 'Hyperkalaemia with cardiac toxicity', 'TCA overdose (alkalinise to reduce free drug)', 'Salicylate / phenobarbital overdose (urine alkalinisation)', 'Some local-anaesthetic-induced cardiac toxicity'],
    contraindications: ['Severe respiratory acidosis (cannot exhale CO₂)', 'Alkalosis', 'Hypokalaemia (will worsen)', 'Hypernatraemia'],
    sideEffects: ['Hypernatraemia', 'Hypokalaemia (intracellular shift)', 'Hyperosmolar state', 'Paradoxical CSF acidosis', 'Tissue necrosis with extravasation'],
    complications: ['Pulmonary oedema (Na load)', 'Severe hypokalaemia → arrhythmia', 'Worsened intracellular acidosis if minute ventilation inadequate'],
    monitoring: ['ABG (especially CO₂)', 'Na⁺, K⁺, ionised Ca²⁺'],
    pearls: ['Routine bicarbonate is NOT recommended in cardiac arrest unless hyperK⁺ / TCA overdose / pre-existing severe metabolic acidosis.', 'Standard: 1 mEq/kg IV — recheck ABG at 10 min.'],
  },

  insulin: {
    mechanism: 'Pancreatic peptide hormone — drives glucose + K⁺ intracellularly; multiple anabolic effects.',
    pharmacokinetics: 'Regular insulin IV onset 5 min, peak 30–60 min, duration 2 h.',
    indications: ['Hyperkalaemia (10 U regular insulin + 25 g D50 — drives K⁺ into cells)', 'DKA / HHS (infusion 0.05–0.1 U/kg/h)', 'Peri-operative blood-glucose control'],
    contraindications: ['Hypoglycaemia (without simultaneous D50)', 'Hypokalaemia'],
    sideEffects: ['Hypoglycaemia (THE major risk)', 'Hypokalaemia (intracellular shift)'],
    complications: ['Severe hypoglycaemia / coma if D50 not co-administered', 'Hypokalaemic arrhythmia'],
    monitoring: ['POC glucose q15 min × 1 h after dose', 'K⁺'],
    pearls: ['Always co-administer D50 25 g unless glucose > 250 mg/dL.', 'For hyperK⁺, K⁺ falls 0.5–1 mEq/L within 30 min — pair with calcium for cardiac stabilisation.'],
  },

  dextrose50: {
    mechanism: 'Concentrated glucose solution — directly raises serum glucose, paired with insulin in hyperK⁺ to prevent hypoglycaemia.',
    pharmacokinetics: 'Onset seconds.',
    indications: ['Symptomatic hypoglycaemia', 'Co-administration with insulin in hyperK⁺ treatment'],
    contraindications: ['Hyperglycaemia without hyperK⁺', 'Anuric patient (relative — fluid load)'],
    sideEffects: ['Phlebitis / extravasation necrosis (highly hyperosmolar)', 'Rebound hyperglycaemia'],
    complications: ['Tissue necrosis with extravasation — give through CVC ideally', 'Hyperosmolar coma if very large doses'],
    monitoring: ['POC glucose'],
    pearls: ['25 g (50 mL of 50 %) raises glucose ~50 mg/dL in adults.', 'Children: D10 5 mL/kg or D25 2 mL/kg — D50 too hyperosmolar for paediatric peripheral veins.'],
  },

  tranexamic: {
    mechanism: 'Synthetic lysine analogue — reversibly binds plasminogen, blocking conversion to plasmin → reduces fibrinolysis.',
    pharmacokinetics: 'Half-life 2–3 h. Renally excreted.',
    indications: ['Major trauma (CRASH-2 trial: give within 3 h of injury)', 'Postpartum haemorrhage (WOMAN trial)', 'Cardiac surgery (reduces post-CPB bleeding)', 'Total joint arthroplasty', 'Heavy menstrual bleeding'],
    contraindications: ['Active intravascular thrombosis (DVT, PE, MI, stroke)', 'Severe renal impairment (relative — reduce dose)', 'History of seizures (high doses associated)'],
    sideEffects: ['Nausea / vomiting', 'Visual disturbance', 'Seizure (high dose, especially in cardiac surgery)'],
    complications: ['Thromboembolism (theoretical — recent meta-analyses are reassuring)', 'Seizures with > 80 mg/kg cardiac doses', 'Inadvertent intrathecal injection (similar vials to bupivacaine — fatal)'],
    monitoring: ['Bleeding / drainage', 'Watch for new neurological / thrombotic symptoms'],
    pearls: ['Trauma: 1 g IV over 10 min, then 1 g over 8 h — must be given within 3 h.', 'Total knee: 1 g IV at induction + 1 g at closure.', 'CHECK the ampoule label — look-alike risk with bupivacaine has been fatal.'],
  },

  // ─────────────── OTHER ADJUNCTS ────────────────────────────────────────
  nitroglycerin: {
    mechanism: 'Releases NO → cGMP-mediated vascular smooth-muscle relaxation. Predominantly venodilator at low doses, also arterial / coronary at higher.',
    pharmacokinetics: 'Onset IV 1–2 min. Half-life 1–4 min.',
    indications: ['Acute coronary syndrome / unstable angina', 'Acute heart failure / pulmonary oedema', 'Hypertensive emergency', 'Coronary vasospasm', 'Uterine relaxation for retained placenta / breech extraction (50–200 mcg IV)'],
    contraindications: ['Severe aortic stenosis', 'HOCM with outflow obstruction', 'Recent PDE-5 inhibitor (sildenafil ≤24 h, tadalafil ≤48 h) — severe hypotension', 'Right ventricular MI (preload-dependent)'],
    sideEffects: ['Hypotension', 'Headache (very common)', 'Reflex tachycardia', 'Methaemoglobinaemia (rare, large doses)', 'Tolerance with continuous infusion > 24 h'],
    complications: ['Severe hypotension / cardiogenic shock', 'Inferior MI worsening (RV-dependent preload)'],
    monitoring: ['Continuous BP', 'Symptoms / pain', 'ECG'],
    pearls: ['SL 0.4 mg q5 min × 3 for angina — call code if no relief.', 'IV: start 5 mcg/min, titrate by 5–10 mcg/min q3–5 min.', 'Tachyphylaxis emerges after 24 h — schedule a nitrate-free interval if chronic.'],
  },

  ondansetron: {
    mechanism: '5-HT3 receptor antagonist — blocks serotonin-mediated nausea pathways at chemoreceptor trigger zone and vagal afferents.',
    pharmacokinetics: 'Onset 30 min IV. Duration 4–6 h. Hepatic CYP3A4.',
    indications: ['Postoperative nausea & vomiting (PONV) prophylaxis + treatment', 'Chemotherapy-induced nausea', 'Hyperemesis gravidarum (off-label)'],
    contraindications: ['Long QT syndrome', 'Concurrent QT-prolonging drugs', 'Severe hepatic failure (reduce dose)'],
    sideEffects: ['Headache', 'Constipation', 'QT prolongation (dose-dependent)', 'Dizziness'],
    complications: ['Torsades de pointes — especially with bolus + other QT-prolongers', 'Serotonin syndrome with MAOI / SSRI (rare)'],
    monitoring: ['ECG QT interval if multiple risk factors'],
    pearls: ['4 mg IV at end of surgery for PONV prophylaxis.', 'Combine with dexamethasone 4 mg for high-risk patients (Apfel score ≥ 3).', 'IV push slowly (≥30 s) to reduce QT effect.'],
  },

  dexamethasone: {
    mechanism: 'Long-acting glucocorticoid (no mineralocorticoid effect). Multiple anti-emetic mechanisms — central + peripheral.',
    pharmacokinetics: 'Onset 1–2 h. Duration 36–72 h.',
    indications: ['PONV prophylaxis (4–8 mg at induction)', 'Cerebral oedema (16 mg loading)', 'Anaphylaxis adjunct', 'Severe asthma / COPD exacerbation', 'COVID-19 with O₂ requirement (RECOVERY trial)'],
    contraindications: ['Systemic fungal infection', 'Cerebral malaria', 'Live vaccine (relative)'],
    sideEffects: ['Perineal itch / burning on rapid IV push (well-described — give slowly)', 'Hyperglycaemia (especially in diabetics)', 'Mood elevation', 'Insomnia'],
    complications: ['Hyperglycaemic crisis in diabetics', 'Avascular necrosis (single dose risk negligible)', 'Wound healing impairment with chronic use'],
    monitoring: ['POC glucose in diabetic'],
    pearls: ['4–8 mg IV at induction — best PONV prophylaxis when given EARLY.', 'Inject slowly to avoid the dreaded perineal burn.', 'Single dose adrenal effects are negligible — no taper needed.'],
  },

  diphenhydramine: {
    mechanism: 'First-generation H1 antihistamine — also antimuscarinic and mild anticholinergic.',
    pharmacokinetics: 'Onset IV 1–3 min. Duration 4–6 h. Hepatic CYP2D6.',
    indications: ['Allergic reactions (adjunct, not primary in anaphylaxis)', 'Drug-induced extrapyramidal reactions (acute dystonia)', 'Insomnia / sedation', 'Pruritus from neuraxial opioids'],
    contraindications: ['Narrow-angle glaucoma', 'Urinary retention / BPH (relative)', 'Concurrent MAOI', 'Severe COPD (relative — anticholinergic effects)'],
    sideEffects: ['Sedation', 'Dry mouth', 'Urinary retention', 'Confusion (especially in elderly)', 'Tachycardia'],
    complications: ['Central anticholinergic syndrome', 'Falls / confusion in elderly (avoid)'],
    pearls: ['Anaphylaxis: epinephrine FIRST; diphenhydramine secondary for hives/itch.', '25–50 mg IV slowly.'],
  },

  heparin: {
    mechanism: 'Activates antithrombin III → inhibits factor IIa (thrombin) and Xa.',
    pharmacokinetics: 'Onset 1 min IV. Half-life 1–2 h (dose-dependent kinetics).',
    indications: ['Cardiopulmonary bypass anticoagulation (300 U/kg)', 'DVT/PE treatment', 'ACS / unstable angina', 'Catheter line patency'],
    contraindications: ['Active major bleeding', 'Severe thrombocytopaenia', 'Heparin-induced thrombocytopaenia (HIT) history', 'Recent intracranial / major surgery (relative)'],
    sideEffects: ['Bleeding', 'Heparin-induced thrombocytopaenia (HIT) — type II is immune-mediated, paradoxically pro-thrombotic', 'Osteoporosis (chronic)', 'Hyperkalaemia'],
    complications: ['Major haemorrhage', 'HIT with thrombosis', 'Skin necrosis (rare)'],
    monitoring: ['ACT (cardiac surgery — target > 480 s)', 'aPTT (target 1.5–2.5× baseline)', 'Anti-Xa for renal failure / pregnancy', 'Platelet count for HIT screening'],
    pearls: ['CPB dose: 300 U/kg, recheck ACT, supplement to target.', 'Reverse with protamine 1 mg per 100 U heparin.', 'For HIT, switch to argatroban or bivalirudin.'],
  },

  protamine: {
    mechanism: 'Strongly basic protein from fish sperm — binds acidic heparin, neutralising it.',
    pharmacokinetics: 'Onset 5 min. Duration matches heparin dose.',
    indications: ['Reversal of heparin (post-CPB, accidental overdose)'],
    contraindications: ['Known protamine allergy', 'Caution with previous protamine exposure (eg insulin NPH, vasectomy, fish allergy)'],
    sideEffects: ['Hypotension (especially with rapid infusion)', 'Pulmonary hypertension / right heart failure', 'Anaphylactoid reaction', 'True anaphylaxis (especially repeated exposure)'],
    complications: ['Severe pulmonary HTN crisis post-CPB', 'Cardiovascular collapse', 'Anaphylaxis'],
    monitoring: ['BP, PA pressures (cardiac surgery)', 'ACT post-reversal'],
    pearls: ['1 mg per 100 U heparin given. Slow administration over 5–10 min minimises CV reactions.', 'Have epinephrine + steroid ready before pushing — anaphylaxis incidence higher than most drugs.'],
  },

  furosemide: {
    mechanism: 'Loop diuretic — inhibits Na/K/2Cl co-transporter in thick ascending Loop of Henle.',
    pharmacokinetics: 'Onset 5 min IV. Duration 2 h.',
    indications: ['Acute pulmonary oedema / heart failure', 'Volume overload', 'Hypercalcaemia', 'Hyperkalaemia (adjunct)', 'Forced diuresis (rare)'],
    contraindications: ['Severe hypovolaemia / hypotension', 'Anuria (no benefit)', 'Allergy to sulfonamides (relative — cross-reactivity rare)'],
    sideEffects: ['Hypokalaemia, hypomagnesaemia, hypocalcaemia', 'Metabolic alkalosis', 'Hypovolaemia, hypotension', 'Ototoxicity (high doses, especially with aminoglycosides)', 'Hyperuricaemia / gout'],
    complications: ['Severe electrolyte disturbance → arrhythmia', 'Pre-renal AKI', 'Permanent ototoxicity'],
    monitoring: ['Electrolytes (K⁺, Mg²⁺)', 'Renal function', 'Urine output'],
    pearls: ['20–40 mg IV bolus; up to 2× home dose if chronic user.', 'Give SLOWLY — rapid IV push doses > 100 mg risk hearing loss.', 'For diuretic resistance, add metolazone or albumin.'],
  },
};
