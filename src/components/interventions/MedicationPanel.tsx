import { useState, useRef } from 'react';
import { Pill, ChevronDown, ChevronRight, Plus, Check, X, Star } from 'lucide-react';
import { useSim } from '../../context/SimulationContext';
import { MEDICATIONS } from '../../data/pharmacology';
import { MedCategory } from '../../types';
import { useAuth } from '../../auth/AuthContext';
import { usePreparedDrugs } from '../../lib/preparedDrugs';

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
  prepared: boolean;
  // In the drawers this toggles the drug in/out of the prepared group; in the
  // prepared group itself it removes it.
  onTogglePrepared: (medId: string) => void;
  inPreparedGroup?: boolean;
}

function SyringeButton({
  medId,
  medName,
  doseLabel,
  category,
  dose,
  onAdminister,
  prepared,
  onTogglePrepared,
  inPreparedGroup,
}: SyringeButtonProps) {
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
        <div className="flex items-center gap-1">
          {isSlow && (
            <span className="text-xs bg-emerald-500 text-black px-1.5 rounded font-bold">SLOW</span>
          )}
          <button
            onClick={() => onTogglePrepared(medId)}
            title={
              inPreparedGroup
                ? 'Remove from your prepared drugs'
                : prepared
                  ? 'In your prepared drugs (click to remove)'
                  : 'Add to your prepared drugs'
            }
            aria-label={inPreparedGroup || prepared ? `Remove ${medName} from prepared drugs` : `Add ${medName} to prepared drugs`}
            className={`w-5 h-5 flex items-center justify-center rounded border transition-colors ${
              prepared && !inPreparedGroup
                ? 'bg-emerald-500 text-black border-emerald-400'
                : 'border-white/20 text-current opacity-70 hover:opacity-100 hover:bg-white/10'
            }`}
          >
            {inPreparedGroup ? <X size={12} /> : prepared ? <Check size={12} /> : <Plus size={12} />}
          </button>
        </div>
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
  const { user } = useAuth();
  const prepared = usePreparedDrugs(user?.id);
  const [preparedOpen, setPreparedOpen] = useState(true);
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

  const preparedMeds = prepared.ids
    .map((id) => MEDICATIONS.find((m) => m.id === id))
    .filter((m): m is (typeof MEDICATIONS)[number] => !!m);
  const preparedSet = new Set(prepared.ids);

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
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/20 overflow-hidden">
          <button
            onClick={() => setPreparedOpen((o) => !o)}
            className="w-full flex items-center justify-between px-3 py-2 bg-emerald-500/[0.06] hover:bg-emerald-500/[0.1] transition-colors text-xs font-semibold text-emerald-200 uppercase tracking-wider"
          >
            <span className="flex items-center gap-1.5">
              <Star size={12} />
              Your Prepared Drugs
              <span className="text-emerald-400/70 normal-case font-normal">({preparedMeds.length})</span>
            </span>
            {preparedOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>
          {preparedOpen &&
            (preparedMeds.length === 0 ? (
              <div className="px-3 py-3 text-xs text-gray-400 flex items-center gap-1.5">
                Tap <Plus size={12} className="inline text-emerald-300" /> on any drug below to keep it here for quick access.
              </div>
            ) : (
              <div className="p-2 grid grid-cols-2 gap-2">
                {preparedMeds.map((med) => (
                  <SyringeButton
                    key={med.id}
                    medId={med.id}
                    medName={med.name}
                    doseLabel={med.doseLabel}
                    color={med.color}
                    category={med.category}
                    dose={dose}
                    onAdminister={administerMedication}
                    prepared
                    inPreparedGroup
                    onTogglePrepared={prepared.remove}
                  />
                ))}
              </div>
            ))}
        </div>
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
                    prepared={preparedSet.has(med.id)}
                    onTogglePrepared={prepared.toggle}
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
