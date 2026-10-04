import React, { useState } from 'react';
import { ChevronDown, Minus, Plus, X } from 'lucide-react';
import { formatClock, parseClock } from '../../../data/scenarioAuthoring';
import { inputCls, inputInvalidCls, eyebrowCls } from './theme';

// ─── Layout ─────────────────────────────────────────────────────────────────

export function StepHeader({ eyebrow, title, description, action }: {
  eyebrow: string;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0 max-w-2xl">
        <div className={`${eyebrowCls} mb-1.5`}>{eyebrow}</div>
        <h2 className="font-display text-2xl font-bold leading-tight text-[#E8F2F0]">{title}</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-[#7E9A96]">{description}</p>
      </div>
      {action}
    </div>
  );
}

export function Section({ title, description, action, children, className = '' }: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`mb-7 ${className}`}>
      <div className="mb-3 flex items-end justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-[#E8F2F0]">{title}</h3>
          {description && <p className="mt-0.5 text-xs leading-relaxed text-[#6B8783]">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Field({ label, htmlFor, hint, error, aside, children, className = '' }: {
  label: string;
  htmlFor?: string;
  hint?: React.ReactNode;
  error?: string | null;
  aside?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <label htmlFor={htmlFor} className="text-xs font-medium tracking-wide text-[#9DB8B4]">
          {label}
        </label>
        {aside && <span className="font-mono text-[10px] text-[#566F6C]">{aside}</span>}
      </div>
      {children}
      {error ? (
        <p className="mt-1.5 text-xs text-[#FF8A93]" role="alert">{error}</p>
      ) : hint ? (
        <p className="mt-1.5 text-xs leading-relaxed text-[#5E7A77]">{hint}</p>
      ) : null}
    </div>
  );
}

// ─── Inputs ─────────────────────────────────────────────────────────────────

type InputProps = React.InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean };

export const TextInput = React.forwardRef<HTMLInputElement, InputProps>(function TextInput({ invalid, className = '', ...rest }, ref) {
  return <input ref={ref} type="text" {...rest} className={`${inputCls} ${invalid ? inputInvalidCls : ''} ${className}`} />;
});

export function TextArea({ invalid, className = '', ...rest }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }) {
  return <textarea {...rest} className={`${inputCls} resize-y leading-relaxed ${invalid ? inputInvalidCls : ''} ${className}`} />;
}

export function Select({ value, onChange, children, id, ariaLabel, invalid, className = '', compact }: {
  value: string;
  onChange: (v: string) => void;
  children: React.ReactNode;
  id?: string;
  ariaLabel?: string;
  invalid?: boolean;
  className?: string;
  compact?: boolean;
}) {
  return (
    <div className={`relative ${className}`}>
      <select
        id={id}
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`or-select or-focus w-full cursor-pointer appearance-none rounded-md pr-8 text-[#E8F2F0] transition-colors ${
          compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-sm'
        } ${invalid ? '!border-[rgba(255,90,102,0.6)]' : ''}`}
      >
        {children}
      </select>
      <ChevronDown size={14} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5E7A77]" />
    </div>
  );
}

const tidy = (n: number) => Number(n.toFixed(2)).toString();

/** Free-typing numeric input: commits valid numbers as you type, clamps on
 *  blur, arrow keys step. `scale` shows fractions as percentages. */
export function NumberInput({ value, onChange, min, max, step = 1, unit, scale = 1, id, ariaLabel, invalid, className = '', compact }: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  scale?: number;
  id?: string;
  ariaLabel?: string;
  invalid?: boolean;
  className?: string;
  compact?: boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const clamp = (n: number) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n));
  const shown = draft ?? (Number.isFinite(value) ? tidy(value * scale) : '');

  return (
    <div className={`relative ${className}`}>
      <input
        id={id}
        aria-label={ariaLabel}
        type="text"
        inputMode="decimal"
        value={shown}
        onFocus={(e) => {
          setDraft(tidy(value * scale));
          e.target.select();
        }}
        onChange={(e) => {
          setDraft(e.target.value);
          const n = parseFloat(e.target.value);
          if (Number.isFinite(n)) onChange(n / scale);
        }}
        onBlur={() => {
          const n = parseFloat(draft ?? '');
          if (Number.isFinite(n)) onChange(clamp(n / scale));
          setDraft(null);
        }}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
          e.preventDefault();
          const dir = e.key === 'ArrowUp' ? 1 : -1;
          const next = clamp(Number((value + dir * step * (e.shiftKey ? 10 : 1)).toFixed(4)));
          onChange(next);
          setDraft(tidy(next * scale));
        }}
        className={`${inputCls} font-mono tabular-nums ${compact ? 'py-1.5 text-xs' : ''} ${unit ? 'pr-14' : ''} ${
          invalid ? inputInvalidCls : ''
        }`}
      />
      {unit && (
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[11px] text-[#5E7A77]">
          {unit}
        </span>
      )}
    </div>
  );
}

/** m:ss time entry with ±15 s nudges. */
export function ClockInput({ value, onChange, id, ariaLabel }: {
  value: number;
  onChange: (seconds: number) => void;
  id?: string;
  ariaLabel?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const invalid = draft !== null && parseClock(draft) === null;
  const nudge = (d: number) => onChange(Math.max(0, value + d));

  return (
    <div className="flex items-stretch gap-1">
      <button type="button" onClick={() => nudge(-15)} className="or-focus rounded-md border border-[rgba(148,196,189,0.18)] px-2 text-[#7E9A96] hover:bg-[#162424] hover:text-[#E8F2F0]" aria-label="15 seconds earlier">
        <Minus size={13} />
      </button>
      <div className="w-[5.5rem]">
        <input
          id={id}
          aria-label={ariaLabel}
          type="text"
          inputMode="numeric"
          value={draft ?? formatClock(value)}
          onFocus={(e) => {
            setDraft(formatClock(value));
            e.target.select();
          }}
          onChange={(e) => {
            setDraft(e.target.value);
            const s = parseClock(e.target.value);
            if (s !== null) onChange(s);
          }}
          onBlur={() => setDraft(null)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              e.preventDefault();
              const next = Math.max(0, value + (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 30 : 5));
              onChange(next);
              setDraft(formatClock(next));
            }
          }}
          className={`${inputCls} text-center font-mono tabular-nums ${invalid ? inputInvalidCls : ''}`}
        />
      </div>
      <button type="button" onClick={() => nudge(15)} className="or-focus rounded-md border border-[rgba(148,196,189,0.18)] px-2 text-[#7E9A96] hover:bg-[#162424] hover:text-[#E8F2F0]" aria-label="15 seconds later">
        <Plus size={13} />
      </button>
    </div>
  );
}

// ─── Choice controls ────────────────────────────────────────────────────────

export function Segmented<T extends string | number>({ options, value, onChange, ariaLabel, full }: {
  options: { value: T; label: React.ReactNode; title?: string }[];
  value: T;
  onChange: (v: T) => void;
  ariaLabel: string;
  full?: boolean;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={`${full ? 'flex w-full' : 'inline-flex'} rounded-md border border-[rgba(148,196,189,0.16)] bg-[#0d1a17] p-0.5`}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={active}
            title={o.title}
            onClick={() => onChange(o.value)}
            className={`or-focus ${full ? 'flex-1' : ''} rounded-[5px] px-3 py-1.5 text-xs font-medium transition-colors ${
              active
                ? 'bg-[#1B2D2C] text-[#E8F2F0] shadow-[inset_0_0_0_1px_rgba(148,196,189,0.28)]'
                : 'text-[#7E9A96] hover:text-[#C4D8D5]'
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Tag entry — Enter or comma to add, Backspace to remove. `exclusive` values
 *  (e.g. NKDA) clear the others and are cleared by them. */
export function ChipInput({ values, onChange, placeholder, suggestions = [], exclusive = [], id }: {
  values: string[];
  onChange: (v: string[]) => void;
  placeholder?: string;
  suggestions?: string[];
  exclusive?: string[];
  id?: string;
}) {
  const [text, setText] = useState('');

  const add = (raw: string) => {
    const v = raw.trim();
    if (!v || values.some((x) => x.toLowerCase() === v.toLowerCase())) return;
    const isExclusive = exclusive.some((x) => x.toLowerCase() === v.toLowerCase());
    const rest = isExclusive ? [] : values.filter((x) => !exclusive.some((e) => e.toLowerCase() === x.toLowerCase()));
    onChange([...rest, v]);
  };

  return (
    <div>
      <div className={`${inputCls} flex min-h-[40px] flex-wrap items-center gap-1.5 !py-1.5`}>
        {values.map((v) => (
          <span key={v} className="inline-flex items-center gap-1 rounded bg-[#1B2D2C] py-0.5 pl-2 pr-1 text-xs text-[#E8F2F0]">
            {v}
            <button type="button" onClick={() => onChange(values.filter((x) => x !== v))} className="rounded p-0.5 text-[#7E9A96] hover:bg-white/10 hover:text-white" aria-label={`Remove ${v}`}>
              <X size={11} />
            </button>
          </span>
        ))}
        <input
          id={id}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault();
              add(text);
              setText('');
            } else if (e.key === 'Backspace' && !text && values.length) {
              onChange(values.slice(0, -1));
            }
          }}
          onBlur={() => {
            if (text.trim()) {
              add(text);
              setText('');
            }
          }}
          placeholder={values.length ? '' : placeholder}
          className="min-w-[8rem] flex-1 bg-transparent py-0.5 text-sm text-[#E8F2F0] placeholder-[#4F6866] outline-none"
        />
      </div>
      {suggestions.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {suggestions
            .filter((s) => !values.some((v) => v.toLowerCase() === s.toLowerCase()))
            .map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => add(s)}
                className="or-focus inline-flex items-center gap-1 rounded border border-dashed border-[rgba(148,196,189,0.22)] px-2 py-0.5 text-[11px] text-[#7E9A96] transition-colors hover:border-[rgba(148,196,189,0.45)] hover:text-[#C4D8D5]"
              >
                <Plus size={10} /> {s}
              </button>
            ))}
        </div>
      )}
    </div>
  );
}

// ─── Small display pieces ───────────────────────────────────────────────────

export function DifficultyMeter({ bars, color, label }: { bars: number; color: string; label?: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <div className="flex items-end gap-[3px]" aria-hidden="true">
        {[1, 2, 3].map((i) => (
          <span
            key={i}
            className="w-[3px] rounded-sm"
            style={{ height: 4 + i * 3, backgroundColor: i <= bars ? color : 'rgba(148,196,189,0.15)' }}
          />
        ))}
      </div>
      {label && (
        <span className="font-mono text-[9px] tracking-[0.15em]" style={{ color }}>
          {label}
        </span>
      )}
    </div>
  );
}

export function Trace({ path, color, dim, className = '' }: { path: string; color: string; dim: string; className?: string }) {
  return (
    <svg viewBox="0 0 240 28" preserveAspectRatio="none" className={className} aria-hidden="true">
      <path d={path} fill="none" stroke={`${dim}0.22)`} strokeWidth="1.5" />
      <path d={path} fill="none" stroke={color} strokeWidth="1.5" className="or-trace" />
    </svg>
  );
}
