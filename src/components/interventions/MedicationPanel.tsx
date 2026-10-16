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
  induction: 'bg-purple-950/40 border-purple-500/30 text-purple-200',
  opioid: 'bg-amber-950/40 border-amber-500/30 text-amber-200',
  paralytic: 'bg-blue-950/40 border-blue-500/30 text-blue-200',
  reversal: 'bg-green-950/40 border-green-500/30 text-green-200',
  vasopressor: 'bg-red-950/40 border-red-500/30 text-red-200',
  antiarrhythmic: 'bg-cyan-950/40 border-cyan-500/30 text-cyan-200',
  volatile: 'bg-yellow-950/40 border-yellow-500/30 text-yellow-200',
  bronchodilator: 'bg-sky-950/40 border-sky-500/30 text-sky-200',
  emergency: 'bg-rose-950/50 border-rose-500/40 text-rose-200',
  fluid: 'bg-slate-800/50 border-slate-500/30 text-slate-200',
  other: 'bg-gray-800/50 border-gray-500/30 text-gray-200',
};

interface SyringeButtonProps {
  medId: string;
  medName: string;
  doseLabel: string;
  color: string;
  category: MedCategory;
  dose: number;
  onAdminister: (medId: string, speed: 'fast' | 'slow', dose?: number) => void;
}

function SyringeButton({ medId, medName, doseLabel, category, dose, onAdminister }: SyringeButtonProps) {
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
    onAdminister(medId, slowRef.current ? 'slow' : 'fast', dose);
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
    <div className={`rounded-lg border p-2.5 ${colorCls} select-none backdrop-blur-sm transition-shadow hover:shadow-[0_0_0_1px_rgba(255,255,255,0.08)]`}>
      <div className="flex items-start justify-between mb-1.5">
        <div>
          <div className="font-semibold text-xs leading-tight">{medName}</div>
          <div className="text-xs opacity-70 font-normal">{doseLabel}</div>
        </div>
        {isSlow && (
          <span className="text-xs bg-emerald-500 text-black px-1.5 rounded font-bold">SLOW</span>
        )}
      </div>
      <button
        onMouseDown={handleDown}
        onMouseUp={handleUp}
        onMouseLeave={handleLeave}
        onTouchStart={handleDown}
        onTouchEnd={handleUp}
        className="w-full py-1.5 rounded text-xs font-bold transition-transform active:scale-95 cursor-pointer bg-black/20 hover:bg-black/30"
        style={{
          background: progress > 0 ? `linear-gradient(to right, rgba(255,255,255,0.15) ${progress}%, rgba(0,0,0,0.2) ${progress}%)` : undefined,
          border: '1px solid rgba(255,255,255,0.12)',
        }}
      >
        {progress > 0 ? (isSlow ? 'Release for SLOW push' : 'Hold 3s → SLOW') : 'Push Syringe'}
      </button>
      {progress > 0 && (
        <div className="mt-1.5 h-1.5 bg-black/30 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-none ${isSlow ? 'bg-emerald-400 shadow-[0_0_6px_#2FE08A]' : 'bg-white/40'}`}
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
  const [dose, setDose] = useState(1);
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
    <div className="h-full flex flex-col bg-[#0A1212]">
      <div className="px-4 py-3 border-b border-white/10 bg-black/30 flex items-center gap-2 flex-shrink-0">
        <Pill size={14} className="text-emerald-400" />
        <h2 className="text-sm font-semibold text-gray-200 uppercase tracking-wider">Medication Drawers</h2>
        <span className="text-xs text-gray-500">Hold 3s = slow push</span>
        <div className="ml-auto flex items-center gap-1" title="Multiple of the labelled dose">
          {[0.25, 0.5, 1, 2].map((d) => (
            <button
              key={d}
              onClick={() => setDose(d)}
              className={`px-1.5 py-0.5 rounded text-[11px] font-bold border ${
                dose === d ? 'bg-emerald-500 text-black border-emerald-400' : 'text-gray-400 border-white/15 hover:text-white'
              }`}
            >
              {d}×
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto or-scroll px-3 py-2 space-y-1.5">
        {grouped.map(({ cat, meds }) => (
          <div key={cat} className="rounded-lg border border-white/10 bg-white/[0.02] overflow-hidden">
            <button
              onClick={() => toggle(cat)}
              className="w-full flex items-center justify-between px-3 py-2 bg-white/[0.03] hover:bg-white/[0.06] transition-colors text-xs font-semibold text-gray-300 uppercase tracking-wider"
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
                    dose={dose}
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
