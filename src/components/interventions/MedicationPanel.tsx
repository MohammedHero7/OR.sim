import { useState, useRef } from 'react';
import { Pill, ChevronDown, ChevronRight } from 'lucide-react';
import { useSim } from '../../context/SimulationContext';
import { MEDICATIONS } from '../../data/pharmacology';
import { MedCategory } from '../../types';

const CATEGORY_LABELS: Record<MedCategory, string> = {
  induction: 'Induction / Hypnotics',
  opioid: 'Analgesics (Opioids)',
  paralytic: 'Muscle Relaxants',
  reversal: 'Reversals',
  vasopressor: 'Vasopressors / Inotropes',
  antiarrhythmic: 'Antiarrhythmics',
  volatile: 'Volatile Agents',
  bronchodilator: 'Bronchodilators',
  emergency: 'Emergency Drugs',
  fluid: 'Fluids',
  other: 'Adjuncts',
};

const CATEGORY_COLORS: Record<MedCategory, string> = {
  induction: 'bg-purple-100 border-purple-300 text-purple-800',
  opioid: 'bg-amber-100 border-amber-300 text-amber-800',
  paralytic: 'bg-blue-100 border-blue-300 text-blue-800',
  reversal: 'bg-green-100 border-green-300 text-green-800',
  vasopressor: 'bg-red-100 border-red-300 text-red-800',
  antiarrhythmic: 'bg-cyan-100 border-cyan-300 text-cyan-800',
  volatile: 'bg-yellow-50 border-yellow-300 text-yellow-800',
  bronchodilator: 'bg-sky-100 border-sky-300 text-sky-800',
  emergency: 'bg-rose-200 border-rose-400 text-rose-900',
  fluid: 'bg-slate-100 border-slate-300 text-slate-700',
  other: 'bg-gray-100 border-gray-300 text-gray-700',
};

interface SyringeButtonProps {
  medId: string;
  medName: string;
  doseLabel: string;
  color: string;
  category: MedCategory;
  onAdminister: (medId: string, speed: 'fast' | 'slow') => void;
}

function SyringeButton({ medId, medName, doseLabel, category, onAdminister }: SyringeButtonProps) {
  const [progress, setProgress] = useState(0);
  const [isSlow, setIsSlow] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const slowRef = useRef(false);

  const handleDown = () => {
    slowRef.current = false;
    setIsSlow(false);
    setProgress(0);
    timerRef.current = setInterval(() => {
      setProgress((p) => {
        const next = p + 100 / 30;
        if (next >= 100) {
          slowRef.current = true;
          setIsSlow(true);
          return 100;
        }
        return next;
      });
    }, 100);
  };

  const handleUp = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    onAdminister(medId, slowRef.current ? 'slow' : 'fast');
    setProgress(0);
    setIsSlow(false);
  };

  const handleLeave = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    setProgress(0);
    setIsSlow(false);
  };

  const colorCls = CATEGORY_COLORS[category];

  return (
    <div className={`rounded-lg border p-2.5 ${colorCls} select-none`}>
      <div className="flex items-start justify-between mb-1.5">
        <div>
          <div className="font-semibold text-xs leading-tight">{medName}</div>
          <div className="text-xs opacity-70 font-normal">{doseLabel}</div>
        </div>
        {isSlow && (
          <span className="text-xs bg-green-600 text-white px-1.5 rounded font-bold">SLOW</span>
        )}
      </div>
      <button
        onMouseDown={handleDown}
        onMouseUp={handleUp}
        onMouseLeave={handleLeave}
        onTouchStart={handleDown}
        onTouchEnd={handleUp}
        className="w-full py-1.5 rounded text-xs font-bold transition-transform active:scale-95 cursor-pointer"
        style={{
          background: progress > 0 ? `linear-gradient(to right, rgba(0,0,0,0.15) ${progress}%, transparent ${progress}%)` : undefined,
          border: '1px solid rgba(0,0,0,0.1)',
        }}
      >
        {progress > 0 ? (isSlow ? 'Release for SLOW push' : 'Hold 3s → SLOW') : 'Push Syringe'}
      </button>
      {progress > 0 && (
        <div className="mt-1.5 h-1.5 bg-black/10 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-none ${isSlow ? 'bg-green-600' : 'bg-black/30'}`}
            style={{ width: `${progress}%` }}
          />
        </div>
      )}
    </div>
  );
}

const CATEGORY_ORDER: MedCategory[] = [
  'induction',
  'opioid',
  'paralytic',
  'reversal',
  'vasopressor',
  'antiarrhythmic',
  'bronchodilator',
  'emergency',
  'other',
];
// Volatile agents are excluded — they're titrated via the ventilator vaporizer
// controls rather than by syringe push.  'fluid' is given via the fluid panel.

export default function MedicationPanel() {
  const { administerMedication } = useSim();
  const [openCategories, setOpenCategories] = useState<Set<MedCategory>>(
    new Set(['induction', 'opioid', 'paralytic', 'vasopressor', 'emergency'])
  );

  const toggle = (cat: MedCategory) => {
    setOpenCategories((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) {
        next.delete(cat);
      } else {
        next.add(cat);
      }
      return next;
    });
  };

  const grouped = CATEGORY_ORDER.map((cat) => ({
    cat,
    meds: MEDICATIONS.filter((m) => m.category === cat),
  }));

  return (
    <div className="h-full flex flex-col bg-white">
      <div className="px-4 py-3 border-b border-gray-200 bg-gray-50 flex items-center gap-2">
        <Pill size={14} className="text-gray-600" />
        <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wider">Medication Drawers</h2>
        <span className="text-xs text-gray-400">Hold 3s = slow push</span>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-2 space-y-1">
        {grouped.map(({ cat, meds }) => (
          <div key={cat} className="rounded-lg border border-gray-200 overflow-hidden">
            <button
              onClick={() => toggle(cat)}
              className="w-full flex items-center justify-between px-3 py-2 bg-gray-50 hover:bg-gray-100 transition-colors text-xs font-semibold text-gray-700 uppercase tracking-wider"
            >
              <span>{CATEGORY_LABELS[cat]}</span>
              {openCategories.has(cat) ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>
            {openCategories.has(cat) && (
              <div className="p-2 grid grid-cols-2 gap-2">
                {meds.map((med) => (
                  <SyringeButton
                    key={med.id}
                    medId={med.id}
                    medName={med.name}
                    doseLabel={med.doseLabel}
                    color={med.color}
                    category={med.category}
                    onAdminister={administerMedication}
                  />
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
