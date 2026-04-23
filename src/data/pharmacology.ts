import { Medication, PatientState } from '../types';

export const MEDICATIONS: Medication[] = [
  // INDUCTION / HYPNOTICS
  {
    id: 'propofol',
    name: 'Propofol',
    category: 'induction',
    doseLabel: '1-2.5 mg/kg',
    onset: 35,
    duration: 480,
    color: '#FFFFFF',
    description: '200mg/20mL',
    effects: (state, speed) => {
      const base: Partial<PatientState> = {
        bis: Math.max(35, state.bis - 55),
        isApneic: true,
      };
      if (speed === 'fast') {
        return {
          ...base,
          bpSys: Math.max(50, state.bpSys - 45),
          bpDia: Math.max(25, state.bpDia - 25),
        };
      }
      return {
        ...base,
        bpSys: Math.max(80, state.bpSys - 18),
        bpDia: Math.max(45, state.bpDia - 10),
      };
    },
  },
  {
    id: 'ketamine',
    name: 'Ketamine',
    category: 'induction',
    doseLabel: '1-2 mg/kg',
    onset: 30,
    duration: 600,
    color: '#FFA500',
    description: '500mg/10mL',
    effects: (state) => ({
      bis: Math.max(40, state.bis - 40),
      hr: Math.min(130, state.hr + 25),
      bpSys: Math.min(180, state.bpSys + 25),
      bpDia: Math.min(110, state.bpDia + 15),
    }),
  },
  {
    id: 'etomidate',
    name: 'Etomidate',
    category: 'induction',
    doseLabel: '0.2-0.3 mg/kg',
    onset: 30,
    duration: 240,
    color: '#E0E0E0',
    description: '20mg/10mL',
    effects: (state) => ({
      bis: Math.max(38, state.bis - 52),
      fasciculations: true,
    }),
  },

  // OPIOIDS
  {
    id: 'fentanyl',
    name: 'Fentanyl',
    category: 'opioid',
    doseLabel: '1-2 mcg/kg',
    onset: 90,
    duration: 2700,
    color: '#FFD700',
    description: '250mcg/5mL',
    effects: (state, speed) => {
      if (speed === 'fast') {
        return {
          rr: Math.max(0, state.rr - 10),
          isApneic: true,
          hr: Math.max(30, state.hr - 30),
        };
      }
      return {
        rr: Math.max(4, state.rr - 4),
      };
    },
  },
  {
    id: 'remifentanil',
    name: 'Remifentanil',
    category: 'opioid',
    doseLabel: 'Infusion (mcg/kg/min)',
    onset: 60,
    duration: 240,
    color: '#FFC0CB',
    description: '1mg/250mL NS',
    effects: (state, speed) => {
      if (speed === 'fast') {
        return {
          hr: Math.max(25, state.hr - 40),
          bpSys: Math.max(45, state.bpSys - 50),
          bpDia: Math.max(20, state.bpDia - 30),
          rr: Math.max(0, state.rr - 8),
        };
      }
      return {
        rr: Math.max(6, state.rr - 3),
        hr: Math.max(50, state.hr - 10),
      };
    },
  },
  {
    id: 'morphine',
    name: 'Morphine',
    category: 'opioid',
    doseLabel: '0.05-0.1 mg/kg',
    onset: 300,
    duration: 14400,
    color: '#DDA0DD',
    description: '10mg/mL',
    effects: (state) => ({
      rr: Math.max(6, state.rr - 3),
      hr: Math.max(50, state.hr - 8),
    }),
  },

  // PARALYTICS
  {
    id: 'rocuronium',
    name: 'Rocuronium',
    category: 'paralytic',
    doseLabel: '0.6-1.2 mg/kg',
    onset: 90,
    duration: 2700,
    color: '#87CEEB',
    description: '200mg/20mL',
    effects: () => ({
      tof: 0,
      isParalyzed: true,
      isApneic: true,
    }),
  },
  {
    id: 'succinylcholine',
    name: 'Succinylcholine',
    category: 'paralytic',
    doseLabel: '1-1.5 mg/kg',
    onset: 37,
    duration: 480,
    color: '#98FB98',
    description: '200mg/10mL',
    effects: (state) => ({
      tof: 0,
      isParalyzed: true,
      isApneic: true,
      fasciculations: true,
    }),
  },

  // REVERSALS
  {
    id: 'sugammadex',
    name: 'Sugammadex',
    category: 'reversal',
    doseLabel: '2-16 mg/kg',
    onset: 120,
    duration: 99999,
    color: '#90EE90',
    description: '200mg/2mL',
    effects: () => ({
      tof: 4,
      isParalyzed: false,
    }),
  },
  {
    id: 'neostigmine',
    name: 'Neostigmine',
    category: 'reversal',
    doseLabel: '0.05 mg/kg',
    onset: 300,
    duration: 3600,
    color: '#F0E68C',
    description: '5mg/mL',
    effects: (state) => ({
      tof: Math.min(4, state.tof + 3),
      isParalyzed: state.tof < 2,
      hr: Math.max(30, state.hr - 20),
    }),
  },
  {
    id: 'glycopyrrolate',
    name: 'Glycopyrrolate',
    category: 'other',
    doseLabel: '0.2 mg',
    onset: 60,
    duration: 3600,
    color: '#FFE4B5',
    description: '0.2mg/mL',
    effects: (state) => ({
      hr: Math.min(100, state.hr + 15),
    }),
  },
  {
    id: 'naloxone',
    name: 'Naloxone (Narcan)',
    category: 'reversal',
    doseLabel: '0.04-0.4 mg titrated',
    onset: 120,
    duration: 2700,
    color: '#FF6347',
    description: '0.4mg/mL',
    effects: (state) => ({
      rr: Math.min(16, state.rr + 10),
      isApneic: false,
      bis: Math.min(98, state.bis + 30),
    }),
  },

  // VASOPRESSORS
  {
    id: 'ephedrine',
    name: 'Ephedrine',
    category: 'vasopressor',
    doseLabel: '5-10 mg',
    onset: 90,
    duration: 900,
    color: '#FF8C00',
    description: '50mg/mL',
    effects: (state) => ({
      hr: Math.min(120, state.hr + 20),
      bpSys: Math.min(160, state.bpSys + 30),
      bpDia: Math.min(100, state.bpDia + 15),
    }),
  },
  {
    id: 'phenylephrine',
    name: 'Phenylephrine',
    category: 'vasopressor',
    doseLabel: '50-100 mcg',
    onset: 45,
    duration: 300,
    color: '#DC143C',
    description: '100mcg/mL',
    effects: (state) => ({
      bpSys: Math.min(160, state.bpSys + 35),
      bpDia: Math.min(100, state.bpDia + 20),
      hr: Math.max(45, state.hr - 15),
    }),
  },
  {
    id: 'epinephrine',
    name: 'Epinephrine',
    category: 'vasopressor',
    doseLabel: '10-100 mcg (1mg code)',
    onset: 15,
    duration: 300,
    color: '#FF0000',
    description: '1mg/mL (1:1000)',
    effects: (state) => ({
      hr: Math.min(160, state.hr + 50),
      bpSys: Math.min(200, state.bpSys + 70),
      bpDia: Math.min(120, state.bpDia + 40),
      isArrested: false,
      rhythm: 'nsr' as const,
    }),
  },
  {
    id: 'atropine',
    name: 'Atropine',
    category: 'vasopressor',
    doseLabel: '0.5-1 mg',
    onset: 60,
    duration: 1800,
    color: '#FFB347',
    description: '1mg/mL',
    effects: (state) => ({
      hr: Math.min(110, state.hr + 30),
      rhythm: state.rhythm === 'bradycardia' ? ('nsr' as const) : state.rhythm,
    }),
  },
  {
    id: 'adenosine',
    name: 'Adenosine',
    category: 'emergency',
    doseLabel: '6-12 mg (rapid push)',
    onset: 10,
    duration: 30,
    color: '#9ACD32',
    description: '6mg/2mL',
    effects: (state) => ({
      hr: state.rhythm === 'svt' ? 80 : state.hr,
      rhythm: state.rhythm === 'svt' ? ('nsr' as const) : state.rhythm,
    }),
  },
  {
    id: 'dantrolene',
    name: 'Dantrolene',
    category: 'emergency',
    doseLabel: '2.5 mg/kg',
    onset: 300,
    duration: 14400,
    color: '#6495ED',
    description: '20mg/vial',
    effects: (state) => ({
      hr: Math.max(80, state.hr - 30),
      etco2: Math.max(40, state.etco2 - 40),
      temp: Math.max(37.0, state.temp - 1.5),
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
    description: '500mL bag',
    effects: (state) => ({
      seizures: false,
      hr: Math.max(60, state.hr - 40),
      rhythm: state.rhythm === 'vt' ? ('nsr' as const) : state.rhythm,
    }),
  },
  {
    id: 'ondansetron',
    name: 'Ondansetron',
    category: 'other',
    doseLabel: '4-8 mg',
    onset: 300,
    duration: 21600,
    color: '#E6E6FA',
    description: '4mg/2mL',
    effects: () => ({}),
  },
  {
    id: 'calcium_chloride',
    name: 'Calcium Chloride',
    category: 'emergency',
    doseLabel: '1g (10mL of 10%)',
    onset: 30,
    duration: 1800,
    color: '#F5DEB3',
    description: '1g/10mL',
    effects: (state) => ({
      rhythm: state.rhythm === 'peaked_t' ? ('nsr' as const) : state.rhythm,
      hr: Math.min(80, state.hr + 10),
    }),
  },
  {
    id: 'nitroglycerin',
    name: 'Nitroglycerin',
    category: 'other',
    doseLabel: '100-200 mcg',
    onset: 30,
    duration: 600,
    color: '#F08080',
    description: '50mcg/mL infusion',
    effects: (state) => ({
      bpSys: Math.max(70, state.bpSys - 25),
      bpDia: Math.max(35, state.bpDia - 15),
      stSegment: Math.max(0, state.stSegment - 2),
    }),
  },
];

export const getMedById = (id: string): Medication | undefined =>
  MEDICATIONS.find((m) => m.id === id);
