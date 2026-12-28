import type { ViewChoice } from './ORStage';

const VIEWS: { id: ViewChoice; label: string; hint: string }[] = [
  { id: 'auto', label: 'Auto', hint: 'The camera follows what is happening' },
  { id: 'wide', label: 'Whole', hint: 'Whole patient and equipment' },
  { id: 'airway', label: 'Head', hint: 'Head and airway' },
  { id: 'chest', label: 'Chest', hint: 'Chest' },
];

/** Camera choice for the 3D patient. */
export default function ViewButtons({ value, onChange, className = '' }: {
  value: ViewChoice;
  onChange: (v: ViewChoice) => void;
  className?: string;
}) {
  return (
    <div role="group" aria-label="Camera view" className={`flex overflow-hidden rounded-md border border-line-strong bg-surface/90 ${className}`}>
      {VIEWS.map((v) => (
        <button key={v.id} type="button" title={v.hint} aria-pressed={v.id === value} onClick={() => onChange(v.id)}
          className={`or-focus min-h-[28px] px-2 text-xs font-semibold transition-colors ${v.id === value ? 'bg-accent text-white' : 'text-ink-2 hover:bg-accent-soft hover:text-ink'}`}>
          {v.label}
        </button>
      ))}
    </div>
  );
}
