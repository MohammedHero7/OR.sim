import React, { useState, useRef } from 'react';
import { ChevronDown, ChevronRight, Plus, Check, X, Star } from 'lucide-react';
import { useSim } from '../../context/SimulationContext';
import { MEDICATIONS } from '../../data/pharmacology';
import { drugLabel } from '../../data/drugLabels';
import { MedCategory } from '../../types';
import { useAuth } from '../../auth/AuthContext';
import { usePreparedDrugs } from '../../lib/preparedDrugs';

const CATEGORY_LABELS: Record<MedCategory, string> = {
  induction: 'Induction and sedation',
  opioid: 'Opioids',
  paralytic: 'Muscle relaxants',
  reversal: 'Reversals',
  vasopressor: 'Vasopressors and inotropes',
  antiarrhythmic: 'Antiarrhythmics',
  volatile: 'Volatile agents',
  bronchodilator: 'Bronchodilators',
  emergency: 'Emergency drugs',
  fluid: 'Fluids',
  other: 'Adjuncts',
};

interface SyringeButtonProps {
  medId: string;
  medName: string;
  doseLabel: string;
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
  const pressedRef = useRef(false);

  const handleDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    pressedRef.current = true;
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
    if (!pressedRef.current) return;
    pressedRef.current = false;
    if (timerRef.current) clearInterval(timerRef.current);
    onAdminister(medId, slowRef.current ? 'slow' : 'fast', dose);
    setProgress(0);
    setIsSlow(false);
  };

  const handleLeave = () => {
    pressedRef.current = false;
    if (timerRef.current) clearInterval(timerRef.current);
    setProgress(0);
    setIsSlow(false);
  };

  const label = drugLabel(medId);

  return (
    <div className="flex flex-col rounded-md border border-line-strong bg-surface overflow-hidden select-none">
      {/* The syringe label: class colour, name in black */}
      <div className="flex items-center gap-1.5 border-b border-line-strong py-1 pl-1.5 pr-1" style={label.background}>
        <div
          className={`flex-1 min-w-0 truncate rounded-sm px-1.5 text-[13px] font-bold leading-6 ${
            label.blackBar ? 'bg-black text-white' : label.background.backgroundImage ? 'bg-white/90 text-black' : 'text-black'
          }`}
          title={medName}
        >
          {medName}
        </div>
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
          className={`or-focus w-6 h-6 flex-shrink-0 flex items-center justify-center rounded border transition-colors ${
            prepared && !inPreparedGroup
              ? 'bg-accent text-white border-accent'
              : 'bg-white/90 border-black/30 text-black hover:bg-white'
          }`}
        >
          {inPreparedGroup ? <X size={13} /> : prepared ? <Check size={13} /> : <Plus size={13} />}
        </button>
      </div>
      <div className="flex flex-1 items-center gap-2 p-1.5 pl-3">
        <div className="flex-1 min-w-0 text-[13px] leading-tight text-ink-2">{doseLabel}</div>
        <button
          // Pointer events, not mouse + touch: a tap fires both of those, which
          // gave the dose twice.
          onPointerDown={handleDown}
          onPointerUp={handleUp}
          onPointerLeave={handleLeave}
          onPointerCancel={handleLeave}
          onContextMenu={(e) => e.preventDefault()}
          onClick={(e) => {
            // Keyboard and assistive tech: no pointer, so no hold; a fast push.
            if (e.detail === 0) onAdminister(medId, 'fast', dose);
          }}
          aria-label={`Give ${medName}`}
          className={`or-focus relative h-9 w-[92px] flex-shrink-0 overflow-hidden rounded-md text-[13px] font-semibold text-white touch-manipulation ${
            isSlow ? 'bg-ok' : 'bg-accent hover:bg-accent-dark'
          }`}
        >
          {progress > 0 && !isSlow && (
            <span className="absolute inset-y-0 left-0 bg-accent-dark" style={{ width: `${progress}%` }} />
          )}
          <span className="relative">{isSlow ? 'Slow push' : progress > 0 ? 'Hold' : 'Give'}</span>
        </button>
      </div>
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
    <div className="h-full flex flex-col">
      <div className="px-4 py-2 border-b border-line bg-surface flex flex-wrap items-center gap-x-3 gap-y-1.5 flex-shrink-0">
        <p className="text-[13px] text-ink-2">Tap to give. Hold 3 seconds for a slow push.</p>
        <div className="ml-auto flex items-center gap-2" role="group" aria-label="Multiple of the labelled dose">
          <span className="text-[13px] text-ink-3">Dose</span>
          <div className="flex rounded-md border border-line-strong overflow-hidden">
            {[0.25, 0.5, 1, 2].map((d) => (
              <button
                key={d}
                onClick={() => setDose(d)}
                aria-pressed={dose === d}
                className={`or-focus h-8 px-2.5 text-[13px] font-semibold tabular-nums border-r border-line-strong last:border-r-0 ${
                  dose === d ? 'bg-accent text-white' : 'bg-surface text-ink-2 hover:bg-sunken'
                }`}
              >
                {d}×
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto or-scroll p-3 space-y-3">
        <div className="rounded-lg border border-accent/40 bg-accent-soft overflow-hidden">
          <button
            onClick={() => setPreparedOpen((o) => !o)}
            aria-expanded={preparedOpen}
            className="or-focus w-full flex items-center justify-between px-3 py-2 text-sm font-semibold text-accent-dark"
          >
            <span className="flex items-center gap-1.5">
              <Star size={14} />
              Your prepared drugs
              <span className="font-normal">({preparedMeds.length})</span>
            </span>
            {preparedOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          </button>
          {preparedOpen &&
            (preparedMeds.length === 0 ? (
              <p className="px-3 pb-3 text-[13px] text-ink-2">
                Tap <Plus size={13} className="inline text-accent" aria-label="plus" /> on any drug below to keep it here for quick access.
              </p>
            ) : (
              <div className="px-2 pb-2 grid grid-cols-1 sm:grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-2">
                {preparedMeds.map((med) => (
                  <SyringeButton
                    key={med.id}
                    medId={med.id}
                    medName={med.name}
                    doseLabel={med.doseLabel}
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
          <div key={cat} className="rounded-lg border border-line bg-sunken overflow-hidden">
            <button
              onClick={() => toggle(cat)}
              aria-expanded={openCategories.has(cat)}
              className="or-focus w-full flex items-center justify-between px-3 py-2 text-sm font-semibold text-ink hover:text-accent"
            >
              <span>{CATEGORY_LABELS[cat]}</span>
              {openCategories.has(cat) ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
            </button>
            {openCategories.has(cat) && (
              <div className="px-2 pb-2 grid grid-cols-1 sm:grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-2">
                {meds.map((med) => (
                  <SyringeButton
                    key={med.id}
                    medId={med.id}
                    medName={med.name}
                    doseLabel={med.doseLabel}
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
