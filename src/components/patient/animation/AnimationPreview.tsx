/* Plays any animation on its own. Open the site with ?preview=animations. */
import { Suspense, useCallback, useMemo, useState } from 'react';
import { Canvas, useLoader } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { PatientState } from '../../../types';
import { clinicalSkinFromPatient } from '../clinicalSkin';
import { useClinicalSkin } from '../useClinicalSkin';
import { STAND_IN_PATIENT_ID, patientModelUrl, testPatientOverride } from '../patientModels';
import type { ORStage, ViewChoice } from './ORStage';
import PTPatient from './PTPatient';
import ViewButtons from './ViewButtons';
import type { SequenceName } from './sequences';

const HEALTHY: PatientState = {
  hr: 78, bpSys: 122, bpDia: 76, map: 91, spo2: 99, etco2: 38, rr: 14, bis: 97, tof: 4, tofRatio: 1, nmbType: null, temp: 37,
  glucose: 105, peakPressure: 0, isApneic: false, isIntubated: false, isParalyzed: false, isMasked: false, isArrested: false,
  isBronchospasm: false, isLaryngospasm: false, isVentilating: false, rhythm: 'nsr', stSegment: 0, fasciculations: false,
  seizures: false, sweating: false, pupilSize: 3.5, cyanosis: 0, pallor: 0, flushing: 0, status: 'alive', activeEffects: [],
  airwayInterventions: [], preoxygenated: false, fio2: 0.21, ventMode: 'VC', ventRR: 12, ventTV: 480, ventPinsp: 16, ventPEEP: 5,
  ventIE: 2, etSevoflurane: 0, etIsoflurane: 0, etDesflurane: 0, etN2O: 0, svr: 1200, co: 5, cvp: 5, sv: 70, icp: 10, cpp: 81,
  isAutoregulationBroken: false,
};

const ASLEEP: Partial<PatientState> = { bis: 45, isApneic: true, rr: 0, isParalyzed: true };

/** What the patient is doing. Airway changes run their full sequence. */
const STATES: { label: string; state: Partial<PatientState> }[] = [
  { label: 'Awake and blinking', state: {} },
  { label: 'Pre-oxygenation', state: { preoxygenated: true, fio2: 1 } },
  { label: 'Goes limp, apnoea', state: ASLEEP },
  { label: 'Bag-mask ventilation', state: { ...ASLEEP, isMasked: true } },
  { label: 'Intubation, then ventilator', state: { ...ASLEEP, isApneic: false, isIntubated: true, isVentilating: true } },
  { label: 'Fasciculations', state: { bis: 50, fasciculations: true } },
  { label: 'Seizure', state: { bis: 40, seizures: true } },
  { label: 'Laryngospasm', state: { bis: 65, isLaryngospasm: true } },
  { label: 'Cardiac arrest', state: { bis: 0, rr: 0, isApneic: true, isArrested: true, hr: 0 } },
];

/** Things a clinician does once. */
const ACTIONS: { label: string; name: SequenceName | 'cpr' }[] = [
  { label: 'Give a drug', name: 'drug' },
  { label: 'CPR', name: 'cpr' },
  { label: 'Pads on', name: 'padsOn' },
  { label: 'Shock', name: 'shock' },
  { label: 'Needle decompression', name: 'needle' },
  { label: 'Surgical airway', name: 'cric' },
  { label: 'Failed intubation', name: 'intubateFailed' },
];

function Model({ url, state, view, onStage }: { url: string; state: PatientState; view: ViewChoice; onStage: (s: ORStage | null) => void }) {
  const gltf = useLoader(GLTFLoader, url);
  useClinicalSkin(gltf.scene, clinicalSkinFromPatient(state));
  return <PTPatient scene={gltf.scene} state={state} view={view} onStage={onStage} />;
}

const button = 'or-focus min-h-[40px] rounded-md border px-3 py-2 text-left text-[13px] font-medium transition-colors';

export default function AnimationPreview() {
  const id = useMemo(() => testPatientOverride() ?? STAND_IN_PATIENT_ID, []);
  const [current, setCurrent] = useState(STATES[0]);
  const [view, setView] = useState<ViewChoice>('auto');
  const [stage, setStage] = useState<ORStage | null>(null);
  const onStage = useCallback((s: ORStage | null) => setStage(s), []);
  const state = useMemo(() => ({ ...HEALTHY, ...current.state }), [current]);

  return (
    <div className="flex h-[100dvh] flex-col bg-canvas md:flex-row">
      <aside className="order-last overflow-y-auto border-line bg-surface p-4 md:order-first md:w-72 md:border-r">
        <h1 className="font-display text-lg font-bold text-ink">Animation preview</h1>
        <p className="mt-1 text-[13px] text-ink-2">Patient {id}</p>
        <h2 className="mb-2 mt-4 text-sm font-semibold text-ink">Patient</h2>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-1">
          {STATES.map((s) => (
            <button key={s.label} onClick={() => setCurrent(s)} aria-pressed={s === current}
              className={`${button} ${s === current ? 'border-accent bg-accent-soft text-accent' : 'border-line-strong bg-surface text-ink hover:border-accent'}`}>
              {s.label}
            </button>
          ))}
        </div>
        <h2 className="mb-2 mt-4 text-sm font-semibold text-ink">Actions</h2>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-1">
          {ACTIONS.map((a) => (
            <button key={a.name} disabled={!stage} onClick={() => (a.name === 'cpr' ? stage?.startCpr(12) : stage?.play(a.name))}
              className={`${button} border-line-strong bg-surface text-ink hover:border-accent disabled:opacity-45`}>
              {a.label}
            </button>
          ))}
        </div>
      </aside>
      <main className="relative h-[45dvh] md:h-auto md:flex-1">
        <Canvas>
          <Suspense fallback={null}>
            <Model url={patientModelUrl(id)} state={state} view={view} onStage={onStage} />
          </Suspense>
        </Canvas>
        <ViewButtons value={view} onChange={setView} className="absolute right-3 top-3" />
      </main>
    </div>
  );
}
