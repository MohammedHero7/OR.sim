import { Medication, PatientState } from '../types';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export const MEDICATIONS: Medication[] = [
  // ─────────────── INDUCTION / HYPNOTICS ───────────────
  {
    id: 'propofol',
    name: 'Propofol',
    category: 'induction',
    classLabel: 'GABA-A potentiator (hypnotic)',
    doseLabel: '1.5–2.5 mg/kg',
    onset: 35,
    duration: 480,
    color: '#FFFFFF',
    description: '200 mg / 20 mL (10 mg/mL)',
    details:
      'Lipid-emulsion intravenous hypnotic. Rapid onset (~30 s) and short duration ' +
      '(~5–10 min after a single bolus) due to redistribution. Causes dose-dependent ' +
      'cardiovascular depression — vasodilation + myocardial depression — most pronounced ' +
      'with rapid bolus (RSI), elderly, hypovolaemic patients. Apnea is common with ' +
      'induction doses. Hypertriglyceridaemia and PRIS with prolonged high-dose infusions.',
    effects: (state, speed) => {
      const base: Partial<PatientState> = {
        bis: clamp(state.bis - 55, 35, 100),
        isApneic: true,
        svr: clamp(state.svr - 150, 400, 3000),
        sv: clamp(state.sv - 5, 20, 150),
      };
      if (speed === 'fast') {
        // Sustained part of the induction: a moderate, longer-lasting BP drop.
        return {
          ...base,
          bpSys: clamp(state.bpSys - 18, 50, 220),
          bpDia: clamp(state.bpDia - 10, 25, 140),
          hr: clamp(state.hr - 4, 35, 180),
        };
      }
      return {
        ...base,
        bpSys: clamp(state.bpSys - 12, 70, 220),
        bpDia: clamp(state.bpDia - 6, 40, 140),
      };
    },
    // Rapid-bolus induction → transient deep hypotension that washes out in ~60 s.
    transientEffects: (state, speed) => {
      if (speed !== 'fast') return null;
      return {
        state: {
          bpSys: clamp(state.bpSys - 35, 45, 220),
          bpDia: clamp(state.bpDia - 20, 25, 140),
        },
        duration: 70,
        onset: 12,
      };
    },
  },
  {
    id: 'ketamine',
    name: 'Ketamine',
    category: 'induction',
    doseLabel: '1–2 mg/kg IV',
    onset: 30,
    duration: 600,
    color: '#FFA500',
    description: '500 mg / 10 mL',
    effects: (state) => ({
      bis: clamp(state.bis - 40, 40, 100),
      hr: clamp(state.hr + 25, 40, 180),
      svr: clamp(state.svr + 200, 400, 3000),
      sv: clamp(state.sv + 5, 20, 150),
      bpSys: clamp(state.bpSys + 25, 60, 220),
      bpDia: clamp(state.bpDia + 15, 40, 140),
    }),
  },
  {
    id: 'etomidate',
    name: 'Etomidate',
    category: 'induction',
    doseLabel: '0.2–0.3 mg/kg',
    onset: 30,
    duration: 240,
    color: '#E0E0E0',
    description: '20 mg / 10 mL',
    effects: (state) => ({
      bis: clamp(state.bis - 52, 38, 100),
      // Myoclonus is common; etomidate causes little respiratory depression,
      // so it does not force apnoea (unlike propofol / opioid boluses).
      fasciculations: true,
      rr: clamp(state.rr - 2, 4, 40),
    }),
  },
  {
    id: 'midazolam',
    name: 'Midazolam (Versed)',
    category: 'induction',
    doseLabel: '1–5 mg IV',
    onset: 120,
    duration: 1800,
    color: '#D8BFD8',
    description: '5 mg / 5 mL',
    effects: (state) => ({
      bis: clamp(state.bis - 25, 45, 100),
      rr: clamp(state.rr - 2, 4, 40),
      seizures: false,
    }),
  },
  {
    id: 'dexmedetomidine',
    name: 'Dexmedetomidine (Precedex)',
    category: 'induction',
    doseLabel: '0.2–0.7 mcg/kg/hr',
    onset: 300,
    duration: 3600,
    color: '#B0C4DE',
    description: '200 mcg / 50 mL',
    effects: (state) => ({
      bis: clamp(state.bis - 20, 55, 100),
      hr: clamp(state.hr - 20, 40, 180),
      bpSys: clamp(state.bpSys - 15, 70, 220),
    }),
  },

  // ─────────────── VOLATILE AGENTS ───────────────
  // NOTE: For real-time titration, use the Inhalation Agent vaporizer
  // controls in the ventilation panel.  The bolus-button entries below remain
  // available so a quick "preload" effect can still be administered.
  {
    id: 'sevoflurane',
    name: 'Sevoflurane',
    category: 'volatile',
    classLabel: 'Halogenated ether (volatile)',
    doseLabel: '1–3% (MAC 2.0)',
    onset: 60,
    duration: 600,
    color: '#FFFFE0',
    description: 'Vaporizer 2% in O2',
    details:
      'Halogenated methyl-isopropyl ether. MAC ~2.0% in adults. Pleasant non-pungent ' +
      'odour → drug of choice for inhalational induction in children. Causes ' +
      'dose-dependent vasodilation (↓BP), respiratory depression and a slight ↑HR. ' +
      'Compound A risk with low fresh-gas flows + soda lime (theoretical nephrotoxicity). ' +
      'Trigger for malignant hyperthermia in susceptible patients.',
    effects: (state) => ({
      bis: clamp(state.bis - 35, 40, 100),
      bpSys: clamp(state.bpSys - 15, 60, 220),
      bpDia: clamp(state.bpDia - 8, 40, 140),
      rr: clamp(state.rr - 3, 4, 40),
      etSevoflurane: 2.0,
    }),
  },
  {
    id: 'isoflurane',
    name: 'Isoflurane',
    category: 'volatile',
    classLabel: 'Halogenated ether (volatile)',
    doseLabel: '0.5–2% (MAC 1.2)',
    onset: 90,
    duration: 600,
    color: '#F5F5DC',
    description: 'Vaporizer 1.2% in O2',
    details:
      'Halogenated ether, MAC 1.15%. Cheap, stable, and the longest-running modern ' +
      'volatile. Pungent — not used for inhalational induction. Vasodilator with ' +
      'compensatory mild ↑HR. Coronary steal historically debated. MH trigger.',
    effects: (state) => ({
      bis: clamp(state.bis - 30, 40, 100),
      bpSys: clamp(state.bpSys - 12, 60, 220),
      hr: clamp(state.hr + 5, 40, 180),
      etIsoflurane: 1.2,
    }),
  },
  {
    id: 'desflurane',
    name: 'Desflurane',
    category: 'volatile',
    classLabel: 'Halogenated ether (volatile)',
    doseLabel: '4–8% (MAC 6.0)',
    onset: 45,
    duration: 600,
    color: '#FAFAF0',
    description: 'Tec 6 vaporizer (heated)',
    details:
      'Most insoluble of the modern volatiles → fastest wash-in / wash-out, ideal for ' +
      'long cases or obese patients. MAC ~6%. Highly pungent: NEVER use for inhalational ' +
      'induction (causes laryngospasm, breath-holding). Sympathetic surge with rapid ' +
      'concentration ↑ → ↑HR and ↑BP. Requires a heated vaporizer (Tec 6). MH trigger.',
    effects: (state) => ({
      bis: clamp(state.bis - 30, 40, 100),
      bpSys: clamp(state.bpSys - 10, 60, 220),
      hr: clamp(state.hr + 8, 40, 180),
      etDesflurane: 6.0,
    }),
  },
  {
    id: 'nitrous',
    name: 'Nitrous Oxide (N₂O)',
    category: 'volatile',
    classLabel: 'Inorganic gas (analgesic adjunct)',
    doseLabel: '50–70% in O2 (MAC 104)',
    onset: 30,
    duration: 300,
    color: '#E0FFFF',
    description: 'Wall-supplied N2O blender',
    details:
      'Inorganic gas — MAC 104% (so cannot achieve general anaesthesia alone in normobaric ' +
      'conditions). Used as a 50–70% adjunct to reduce volatile / opioid requirement, with ' +
      'analgesic and second-gas-effect properties. Diffuses into closed gas spaces ' +
      '(avoid in pneumothorax, bowel obstruction, middle-ear surgery, ophthalmic ' +
      'gas-bubble cases). Inactivates B12 / methionine synthase with prolonged use.',
    effects: (state) => ({
      bis: clamp(state.bis - 10, 50, 100),
      etN2O: 60,
    }),
  },

  // ─────────────── OPIOIDS ───────────────
  {
    id: 'fentanyl',
    name: 'Fentanyl',
    category: 'opioid',
    doseLabel: '1–2 mcg/kg',
    onset: 90,
    duration: 2700,
    color: '#FFD700',
    description: '250 mcg / 5 mL (50 mcg/mL)',
    effects: (state, speed) => {
      if (speed === 'fast') {
        return {
          rr: clamp(state.rr - 10, 0, 40),
          isApneic: true,
          hr: clamp(state.hr - 18, 35, 180),
        };
      }
      return { rr: clamp(state.rr - 4, 2, 40) };
    },
  },
  {
    id: 'remifentanil',
    name: 'Remifentanil',
    category: 'opioid',
    doseLabel: '0.05–0.25 mcg/kg/min',
    onset: 60,
    duration: 240,
    color: '#FFC0CB',
    description: '1 mg / 250 mL NS',
    effects: (state, speed) => {
      if (speed === 'fast') {
        return {
          hr: clamp(state.hr - 40, 25, 180),
          bpSys: clamp(state.bpSys - 50, 45, 220),
          bpDia: clamp(state.bpDia - 30, 20, 140),
          rr: clamp(state.rr - 8, 0, 40),
          isApneic: true,
        };
      }
      return { rr: clamp(state.rr - 3, 4, 40), hr: clamp(state.hr - 8, 40, 180) };
    },
  },
  {
    id: 'morphine',
    name: 'Morphine',
    category: 'opioid',
    doseLabel: '0.05–0.1 mg/kg',
    onset: 300,
    duration: 14400,
    color: '#DDA0DD',
    description: '10 mg / mL',
    effects: (state) => ({
      rr: clamp(state.rr - 3, 4, 40),
      hr: clamp(state.hr - 8, 40, 180),
      bpSys: clamp(state.bpSys - 10, 60, 220),
    }),
  },
  {
    id: 'hydromorphone',
    name: 'Hydromorphone (Dilaudid)',
    category: 'opioid',
    doseLabel: '0.2–1 mg IV',
    onset: 180,
    duration: 14400,
    color: '#CD853F',
    description: '1 mg / mL',
    effects: (state) => ({
      rr: clamp(state.rr - 4, 3, 40),
      bpSys: clamp(state.bpSys - 8, 60, 220),
    }),
  },

  // ─────────────── PARALYTICS ───────────────
  {
    id: 'rocuronium',
    name: 'Rocuronium',
    category: 'paralytic',
    doseLabel: '0.6–1.2 mg/kg',
    onset: 60,
    duration: 2700,
    color: '#87CEEB',
    description: '100 mg / 10 mL',
    effects: () => ({ tof: 0, isParalyzed: true, isApneic: true }),
  },
  {
    id: 'succinylcholine',
    name: 'Succinylcholine',
    category: 'paralytic',
    doseLabel: '1–1.5 mg/kg',
    onset: 37,
    duration: 480,
    color: '#98FB98',
    description: '200 mg / 10 mL',
    effects: () => ({ tof: 0, isParalyzed: true, isApneic: true, fasciculations: true }),
  },
  {
    id: 'vecuronium',
    name: 'Vecuronium',
    category: 'paralytic',
    doseLabel: '0.08–0.1 mg/kg',
    onset: 180,
    duration: 2400,
    color: '#ADD8E6',
    description: '10 mg vial reconstituted',
    effects: () => ({ tof: 0, isParalyzed: true, isApneic: true }),
  },
  {
    id: 'cisatracurium',
    name: 'Cisatracurium',
    category: 'paralytic',
    doseLabel: '0.15–0.2 mg/kg',
    onset: 150,
    duration: 3000,
    color: '#AFEEEE',
    description: '10 mg / 5 mL',
    effects: () => ({ tof: 0, isParalyzed: true, isApneic: true }),
  },

  // ─────────────── REVERSALS ───────────────
  {
    id: 'sugammadex',
    name: 'Sugammadex (Bridion)',
    category: 'reversal',
    doseLabel: '2–16 mg/kg',
    onset: 90,
    duration: 7200,
    color: '#90EE90',
    description: '200 mg / 2 mL',
    effects: () => ({ tof: 4, isParalyzed: false }),
  },
  {
    id: 'neostigmine',
    name: 'Neostigmine',
    category: 'reversal',
    doseLabel: '40–70 mcg/kg + glyco',
    onset: 300,
    duration: 3600,
    color: '#F0E68C',
    description: '5 mg / 10 mL',
    // Anticholinesterase only works once some twitches have returned (TOF >= 2);
    // it cannot reverse a deep block.
    effects: (state) => {
      const canReverse = state.tof >= 2;
      return {
        tof: canReverse ? clamp(state.tof + 2, 0, 4) : state.tof,
        isParalyzed: canReverse ? false : state.isParalyzed,
        hr: clamp(state.hr - 20, 35, 180),
      };
    },
  },
  {
    id: 'glycopyrrolate',
    name: 'Glycopyrrolate',
    category: 'reversal',
    doseLabel: '0.2 mg / 1 mg Neo',
    onset: 60,
    duration: 3600,
    color: '#FFE4B5',
    description: '0.2 mg / mL',
    effects: (state) => ({ hr: clamp(state.hr + 15, 40, 180) }),
  },
  {
    id: 'naloxone',
    name: 'Naloxone (Narcan)',
    category: 'reversal',
    doseLabel: '0.04–0.4 mg titrate',
    onset: 60,
    duration: 2700,
    color: '#FF6347',
    description: '0.4 mg / mL',
    effects: (state) => ({
      rr: clamp(state.rr + 10, 4, 40),
      isApneic: false,
      bis: clamp(state.bis + 10, 0, 98),
    }),
  },
  {
    id: 'flumazenil',
    name: 'Flumazenil (Romazicon)',
    category: 'reversal',
    doseLabel: '0.2 mg q1min',
    onset: 90,
    duration: 1800,
    color: '#FFA07A',
    description: '0.1 mg / mL',
    effects: (state) => ({ bis: clamp(state.bis + 25, 0, 98), rr: clamp(state.rr + 6, 4, 40) }),
  },

  // ─────────────── VASOPRESSORS / INOTROPES ───────────────
  {
    id: 'ephedrine',
    name: 'Ephedrine',
    category: 'vasopressor',
    doseLabel: '5–10 mg IV',
    onset: 60,
    duration: 900,
    color: '#FF8C00',
    description: '50 mg / mL',
    effects: (state) => ({
      hr: clamp(state.hr + 20, 40, 180),
      svr: clamp(state.svr + 150, 400, 3000),
      sv: clamp(state.sv + 10, 20, 150),
      bpSys: clamp(state.bpSys + 30, 50, 220),
      bpDia: clamp(state.bpDia + 15, 30, 140),
    }),
  },
  {
    id: 'phenylephrine',
    name: 'Phenylephrine (Neo)',
    category: 'vasopressor',
    doseLabel: '50–200 mcg bolus',
    onset: 30,
    duration: 300,
    color: '#DC143C',
    description: '100 mcg / mL',
    effects: (state) => ({
      svr: clamp(state.svr + 400, 400, 3500),
      bpSys: clamp(state.bpSys + 35, 50, 220),
      bpDia: clamp(state.bpDia + 20, 30, 140),
      hr: clamp(state.hr - 12, 40, 180),
    }),
  },
  {
    id: 'epinephrine',
    name: 'Epinephrine',
    category: 'vasopressor',
    doseLabel: '10 mcg–1 mg (code)',
    onset: 15,
    duration: 300,
    color: '#FF0000',
    description: '1 mg / 10 mL (1:10 000)',
    effects: (state) => ({
      hr: clamp(state.hr + 45, 40, 200),
      svr: clamp(state.svr + 300, 400, 3500),
      sv: clamp(state.sv + 20, 20, 150),
      bpSys: clamp(state.bpSys + 70, 40, 230),
      bpDia: clamp(state.bpDia + 35, 30, 160),
      isArrested: false,
      rhythm: state.isArrested ? ('nsr' as const) : state.rhythm,
    }),
  },
  {
    id: 'norepinephrine',
    name: 'Norepinephrine (Levo)',
    category: 'vasopressor',
    doseLabel: '0.05–1 mcg/kg/min',
    onset: 30,
    duration: 600,
    color: '#B22222',
    description: '4 mg / 250 mL',
    effects: (state) => ({
      svr: clamp(state.svr + 350, 400, 3500),
      sv: clamp(state.sv + 8, 20, 150),
      bpSys: clamp(state.bpSys + 40, 50, 230),
      bpDia: clamp(state.bpDia + 25, 30, 160),
      hr: clamp(state.hr + 5, 40, 180),
    }),
  },
  {
    id: 'vasopressin',
    name: 'Vasopressin',
    category: 'vasopressor',
    doseLabel: '1–2 U bolus (vasoplegia) / 0.01–0.04 U/min',
    onset: 60,
    duration: 1800,
    color: '#8B0000',
    description: '20 U / mL',
    effects: (state) => ({
      bpSys: clamp(state.bpSys + 35, 50, 220),
      bpDia: clamp(state.bpDia + 20, 30, 140),
      hr: clamp(state.hr - 5, 40, 180),
    }),
  },
  {
    id: 'atropine',
    name: 'Atropine',
    category: 'vasopressor',
    doseLabel: '0.5–1 mg IV',
    onset: 60,
    duration: 1800,
    color: '#FFB347',
    description: '1 mg / mL',
    effects: (state) => ({
      hr: clamp(state.hr + 30, 40, 160),
      rhythm: state.rhythm === 'bradycardia' ? ('nsr' as const) : state.rhythm,
    }),
  },
  {
    id: 'dopamine',
    name: 'Dopamine',
    category: 'vasopressor',
    doseLabel: '5–20 mcg/kg/min',
    onset: 60,
    duration: 600,
    color: '#D2691E',
    description: '400 mg / 250 mL',
    effects: (state) => ({
      hr: clamp(state.hr + 15, 40, 180),
      bpSys: clamp(state.bpSys + 25, 50, 220),
    }),
  },

  // ─────────────── ANTIARRHYTHMICS ───────────────
  {
    id: 'adenosine',
    name: 'Adenosine',
    category: 'antiarrhythmic',
    doseLabel: '6–12 mg RAPID push',
    onset: 10,
    duration: 30,
    color: '#9ACD32',
    description: '6 mg / 2 mL',
    effects: (state) => ({
      hr: state.rhythm === 'svt' ? 80 : state.hr,
      rhythm: state.rhythm === 'svt' ? ('nsr' as const) : state.rhythm,
    }),
  },
  {
    id: 'amiodarone',
    name: 'Amiodarone',
    category: 'antiarrhythmic',
    doseLabel: '300 mg (VF) / 150 mg',
    onset: 120,
    duration: 3600,
    color: '#4682B4',
    description: '150 mg / 3 mL',
    effects: (state) => ({
      rhythm: state.rhythm === 'vt' ? ('nsr' as const) : state.rhythm,
      hr: clamp(state.hr - 15, 40, 180),
    }),
  },
  {
    id: 'lidocaine',
    name: 'Lidocaine',
    category: 'antiarrhythmic',
    doseLabel: '1–1.5 mg/kg IV',
    onset: 45,
    duration: 1200,
    color: '#778899',
    description: '100 mg / 5 mL',
    effects: (state) => ({
      rhythm: state.rhythm === 'vt' ? ('nsr' as const) : state.rhythm,
      hr: clamp(state.hr - 10, 40, 180),
    }),
  },
  {
    id: 'esmolol',
    name: 'Esmolol (Brevibloc)',
    category: 'antiarrhythmic',
    doseLabel: '0.5 mg/kg bolus',
    onset: 60,
    duration: 600,
    color: '#5F9EA0',
    description: '100 mg / 10 mL',
    effects: (state) => ({
      hr: clamp(state.hr - 30, 40, 180),
      bpSys: clamp(state.bpSys - 15, 60, 220),
    }),
  },
  {
    id: 'labetalol',
    name: 'Labetalol',
    category: 'antiarrhythmic',
    doseLabel: '5–20 mg IV',
    onset: 120,
    duration: 3600,
    color: '#708090',
    description: '5 mg / mL',
    effects: (state) => ({
      hr: clamp(state.hr - 20, 40, 180),
      bpSys: clamp(state.bpSys - 25, 60, 220),
      bpDia: clamp(state.bpDia - 15, 40, 140),
    }),
  },
  {
    id: 'magnesium',
    name: 'Magnesium Sulfate',
    category: 'antiarrhythmic',
    doseLabel: '2 g IV over 10 min',
    onset: 60,
    duration: 1800,
    color: '#AFEEEE',
    description: '5 g / 50 mL',
    effects: (state) => ({
      hr: clamp(state.hr - 10, 40, 180),
      rhythm: state.rhythm === 'vt' ? ('nsr' as const) : state.rhythm,
      seizures: false,
    }),
  },

  // ─────────────── BRONCHODILATORS ───────────────
  {
    id: 'albuterol',
    name: 'Albuterol (nebulized)',
    category: 'bronchodilator',
    doseLabel: '2.5 mg / 3 mL neb',
    onset: 60,
    duration: 1800,
    color: '#C6E2FF',
    description: '2.5 mg unit dose',
    effects: (state) => ({
      isBronchospasm: false,
      hr: clamp(state.hr + 10, 40, 180),
      peakPressure: clamp(state.peakPressure - 15, 5, 60),
    }),
  },
  {
    id: 'ipratropium',
    name: 'Ipratropium',
    category: 'bronchodilator',
    doseLabel: '500 mcg neb',
    onset: 300,
    duration: 3600,
    color: '#E0FFFF',
    description: '500 mcg / 2.5 mL',
    effects: (state) => ({
      isBronchospasm: false,
      peakPressure: clamp(state.peakPressure - 10, 5, 60),
    }),
  },
  {
    id: 'hydrocortisone',
    name: 'Hydrocortisone',
    category: 'bronchodilator',
    doseLabel: '100 mg IV',
    onset: 600,
    duration: 7200,
    color: '#F5DEB3',
    description: '100 mg vial',
    effects: () => ({ isBronchospasm: false }),
  },

  // ─────────────── EMERGENCY ───────────────
  {
    id: 'dantrolene',
    name: 'Dantrolene (Ryanodex)',
    category: 'emergency',
    doseLabel: '2.5 mg/kg IV',
    onset: 120,
    duration: 14400,
    color: '#6495ED',
    description: '250 mg vial',
    effects: (state) => ({
      hr: clamp(state.hr - 25, 40, 180),
      etco2: clamp(state.etco2 - 30, 0, 120),
      temp: clamp(state.temp - 1.2, 30, 43),
    }),
  },
  {
    id: 'intralipid',
    name: 'Intralipid 20%',
    category: 'emergency',
    doseLabel: '1.5 mL/kg bolus',
    onset: 60,
    duration: 3600,
    color: '#FFFACD',
    description: '500 mL bag',
    effects: (state) => ({
      seizures: false,
      rhythm: state.rhythm === 'vt' ? ('nsr' as const) : state.rhythm,
    }),
  },
  {
    id: 'calcium_chloride',
    name: 'Calcium Chloride 10%',
    category: 'emergency',
    doseLabel: '1 g (10 mL)',
    onset: 30,
    duration: 1800,
    color: '#F5DEB3',
    description: '1 g / 10 mL',
    effects: (state) => ({
      rhythm: state.rhythm === 'peaked_t' ? ('nsr' as const) : state.rhythm,
      hr: clamp(state.hr + 8, 40, 180),
    }),
  },
  {
    id: 'sodium_bicarb',
    name: 'Sodium Bicarbonate',
    category: 'emergency',
    doseLabel: '1 mEq/kg',
    onset: 60,
    duration: 1800,
    color: '#E6E6FA',
    description: '50 mEq / 50 mL',
    effects: (state) => ({
      rhythm: state.rhythm === 'peaked_t' ? ('nsr' as const) : state.rhythm,
    }),
  },
  {
    id: 'insulin',
    name: 'Regular Insulin',
    category: 'emergency',
    doseLabel: '10 units + D50',
    onset: 300,
    duration: 7200,
    color: '#F0F8FF',
    description: '100 U / mL',
    effects: (state) => ({
      glucose: clamp(state.glucose - 40, 0, 400),
      rhythm: state.rhythm === 'peaked_t' ? ('nsr' as const) : state.rhythm,
    }),
  },
  {
    id: 'dextrose50',
    name: 'Dextrose 50% (D50)',
    category: 'emergency',
    doseLabel: '25 g (50 mL)',
    onset: 30,
    duration: 3600,
    color: '#FFFFE0',
    description: '25 g / 50 mL',
    effects: (state) => ({
      glucose: clamp(state.glucose + 90, 0, 400),
      seizures: false,
    }),
  },
  {
    id: 'tranexamic',
    name: 'Tranexamic Acid (TXA)',
    category: 'emergency',
    doseLabel: '1 g IV over 10 min',
    onset: 120,
    duration: 10800,
    color: '#E6E6FA',
    description: '1 g / 10 mL',
    effects: () => ({}),
  },

  // ─────────────── OTHER ADJUNCTS ───────────────
  {
    id: 'nitroglycerin',
    name: 'Nitroglycerin',
    category: 'other',
    doseLabel: '50–200 mcg IV',
    onset: 30,
    duration: 600,
    color: '#F08080',
    description: '50 mcg / mL',
    effects: (state) => ({
      svr: clamp(state.svr - 300, 400, 3000),
      bpSys: clamp(state.bpSys - 25, 50, 220),
      bpDia: clamp(state.bpDia - 15, 30, 140),
      stSegment: clamp(state.stSegment - 2, 0, 20),
    }),
  },
  {
    id: 'ondansetron',
    name: 'Ondansetron (Zofran)',
    category: 'other',
    doseLabel: '4–8 mg IV',
    onset: 300,
    duration: 21600,
    color: '#E6E6FA',
    description: '4 mg / 2 mL',
    effects: () => ({}),
  },
  {
    id: 'dexamethasone',
    name: 'Dexamethasone',
    category: 'other',
    doseLabel: '4–8 mg IV',
    onset: 600,
    duration: 43200,
    color: '#FAFAD2',
    description: '4 mg / mL',
    effects: () => ({}),
  },
  {
    id: 'diphenhydramine',
    name: 'Diphenhydramine (Benadryl)',
    category: 'other',
    doseLabel: '25–50 mg IV',
    onset: 120,
    duration: 10800,
    color: '#FFDAB9',
    description: '50 mg / mL',
    effects: (state) => ({ bis: clamp(state.bis - 5, 0, 100) }),
  },
  {
    id: 'heparin',
    name: 'Heparin',
    category: 'other',
    doseLabel: '300 U/kg (CPB)',
    onset: 120,
    duration: 7200,
    color: '#FFB6C1',
    description: '1000 U / mL',
    effects: () => ({}),
  },
  {
    id: 'protamine',
    name: 'Protamine',
    category: 'other',
    doseLabel: '1 mg / 100 U heparin',
    onset: 180,
    duration: 3600,
    color: '#FFC0CB',
    description: '10 mg / mL',
    effects: (state) => ({
      bpSys: clamp(state.bpSys - 10, 60, 220),
    }),
  },
  {
    id: 'furosemide',
    name: 'Furosemide (Lasix)',
    category: 'other',
    doseLabel: '20–40 mg IV',
    onset: 300,
    duration: 7200,
    color: '#FFEFD5',
    description: '40 mg / 4 mL',
    effects: (state) => ({ bpSys: clamp(state.bpSys - 8, 60, 220) }),
  },
];

export const getMedById = (id: string): Medication | undefined =>
  MEDICATIONS.find((m) => m.id === id);

export const getMedsByCategory = (cat: string): Medication[] =>
  MEDICATIONS.filter((m) => m.category === cat);
