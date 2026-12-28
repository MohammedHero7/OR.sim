import { lazy, Suspense } from 'react';
import { AlertTriangle } from 'lucide-react';
import { useSim } from '../../context/SimulationContext';

// Lazy so three.js + the GLB loader only download when the simulator opens,
// not on first paint of the sign-in / scenario screens.
const Patient3D = lazy(() => import('./Patient3D'));

const ASA = ['I', 'II', 'III', 'IV', 'V'];

/** Patient banner (who, allergies), the 3D patient, and what you'd see at the
 *  bedside. Vital signs live on the monitor only, so there is one place to read
 *  each number. */
export default function PatientAvatar() {
  const { patientState: s, selectedScenario } = useSim();
  const p = selectedScenario?.patientInfo;
  const allergies = (p?.allergies ?? []).filter((a) => a && a !== 'NKDA');

  const signs: { tone: Tone; text: string }[] = [];
  if (s.isArrested && s.status !== 'dead') signs.push({ tone: 'danger', text: 'Cardiac arrest: begin CPR' });
  if (s.seizures) signs.push({ tone: 'danger', text: 'Seizure activity' });
  if (s.isBronchospasm) signs.push({ tone: 'danger', text: 'Wheeze, high airway pressure' });
  if (s.cyanosis > 0.3) signs.push({ tone: 'info', text: 'Cyanosed' });
  if (s.pallor > 0.3) signs.push({ tone: 'neutral', text: 'Pale, likely hypovolaemic' });
  if (s.flushing > 0.3) signs.push({ tone: 'danger', text: 'Flushed: histamine or anaphylaxis' });
  if (s.fasciculations && !s.isArrested) signs.push({ tone: 'warn', text: 'Fasciculations' });
  if (s.sweating && !s.isArrested) signs.push({ tone: 'warn', text: 'Diaphoretic' });
  if (s.temp > 38.5) signs.push({ tone: 'danger', text: `Hyperthermia ${s.temp.toFixed(1)} °C` });
  if (s.glucose < 70) signs.push({ tone: 'warn', text: `Hypoglycaemia ${Math.round(s.glucose)} mg/dL` });

  return (
    <section aria-label="Patient" className="h-full flex flex-col bg-surface">
      {p && (
        <div className="px-4 pt-3 pb-2.5 border-b border-line">
          <h2 className="font-display text-lg font-bold leading-tight text-ink truncate">{p.name}</h2>
          <p className="text-[13px] text-ink-2 mt-0.5 truncate" title={p.procedure}>{p.procedure}</p>
          <dl className="mt-2 grid grid-cols-4 gap-2">
            <Fact label="Age" value={`${p.age} y`} />
            <Fact label="Weight" value={`${p.weight} kg`} />
            <Fact label="Height" value={`${p.height} cm`} />
            <Fact label="ASA" value={ASA[p.asa - 1] ?? `${p.asa}`} />
          </dl>
        </div>
      )}
      {p && (allergies.length > 0 ? (
        <div className="flex items-center gap-2 bg-danger px-4 py-1.5 text-[13px] font-semibold text-white">
          <AlertTriangle size={14} className="flex-shrink-0" aria-hidden="true" />
          Allergy: {allergies.join(', ')}
        </div>
      ) : (
        <div className="border-b border-line bg-sunken px-4 py-1.5 text-[13px] text-ink-2">No known drug allergies</div>
      ))}

      {/* 3D patient */}
      <div className="flex-1 min-h-0 relative bg-gradient-to-b from-sunken to-canvas">
        <Suspense fallback={null}>
          <Patient3D />
        </Suspense>
        {s.status === 'dead' && (
          <div className="absolute inset-0 flex items-center justify-center bg-ink/60 text-white text-base font-semibold">
            Deceased
          </div>
        )}
        {signs.length > 0 && (
          <ul className="absolute inset-x-2 bottom-2 flex flex-wrap gap-1" aria-label="Clinical signs">
            {signs.map((sign) => (
              <li key={sign.text} className={`rounded border px-2 py-0.5 text-xs font-semibold ${TONES[sign.tone]}`}>
                {sign.text}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

type Tone = 'danger' | 'warn' | 'info' | 'neutral';
const TONES: Record<Tone, string> = {
  danger: 'bg-danger-soft text-danger border-danger/40',
  warn: 'bg-warn-soft text-warn border-warn/40',
  info: 'bg-info-soft text-info border-info/40',
  neutral: 'bg-surface text-ink-2 border-line-strong',
};

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-ink-3">{label}</dt>
      <dd className="text-sm font-semibold text-ink tabular-nums whitespace-nowrap">{value}</dd>
    </div>
  );
}
