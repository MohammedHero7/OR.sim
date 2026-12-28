import { useState } from 'react';
import { X, Minus, Plus } from 'lucide-react';

interface LimitSetterProps {
  label: string;
  unit: string;
  low: number;
  high: number;
  onClose: () => void;
  onSave: (low: number, high: number) => void;
  min?: number;
  max?: number;
  step?: number;
  noHigh?: boolean;
}

export default function LimitSetter({
  label, unit, low: initialLow, high: initialHigh, onClose, onSave, min = 0, max = 300, step = 1, noHigh = false
}: LimitSetterProps) {
  const [low, setLow] = useState(initialLow);
  const [high, setHigh] = useState(initialHigh);

  return (
    <div className="absolute inset-0 z-[60] bg-black/70 flex items-center justify-center p-4">
      <div role="dialog" aria-label={`${label} alarm limits`} className="bg-surface text-ink rounded-lg shadow-2xl w-full max-w-xs">
        <div className="flex items-center justify-between px-4 py-3 border-b border-line">
          <h3 className="font-semibold text-base">{label} alarm limits</h3>
          <button onClick={onClose} aria-label="Close" className="or-focus text-ink-3 hover:text-ink transition-colors">
            <X size={18} />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {!noHigh && (
            <Stepper
              label="Upper limit" value={high} unit={unit}
              onDown={() => setHigh((h) => Math.max(low + step, h - step))}
              onUp={() => setHigh((h) => Math.min(max, h + step))}
            />
          )}
          <Stepper
            label="Lower limit" value={low} unit={unit}
            onDown={() => setLow((l) => Math.max(min, l - step))}
            onUp={() => setLow((l) => Math.min(!noHigh ? high - step : max, l + step))}
          />
        </div>

        <div className="px-4 pb-4 flex gap-2">
          <button
            onClick={onClose}
            className="or-focus flex-1 h-10 border border-line-strong hover:bg-sunken text-ink-2 rounded-md transition-colors text-sm font-medium"
          >
            Cancel
          </button>
          <button
            onClick={() => {
              onSave(low, high);
              onClose();
            }}
            className="or-focus flex-1 h-10 bg-accent hover:bg-accent-dark text-white rounded-md transition-colors text-sm font-semibold"
          >
            Save limits
          </button>
        </div>
      </div>
    </div>
  );
}

function Stepper({ label, value, unit, onDown, onUp }: { label: string; value: number; unit: string; onDown: () => void; onUp: () => void }) {
  const btn = 'or-focus h-11 w-14 border border-line-strong rounded-md flex items-center justify-center text-ink hover:bg-sunken';
  return (
    <div>
      <div className="text-sm text-ink-2 mb-1.5">{label}</div>
      <div className="flex items-center justify-between gap-3">
        <button onClick={onDown} aria-label={`Lower the ${label.toLowerCase()}`} className={btn}><Minus size={18} /></button>
        <div className="font-monitor text-2xl">
          {value} <span className="font-sans text-xs font-normal text-ink-3">{unit}</span>
        </div>
        <button onClick={onUp} aria-label={`Raise the ${label.toLowerCase()}`} className={btn}><Plus size={18} /></button>
      </div>
    </div>
  );
}
