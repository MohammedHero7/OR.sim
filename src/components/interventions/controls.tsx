import React from 'react';
import { ChevronDown } from 'lucide-react';

/** Slider row with label + live value readout. */
export function SliderRow({
  label,
  unit,
  min,
  max,
  step,
  value,
  onChange,
  disabled,
  accent = '#0A6C7D',
  decimals,
}: {
  label: string;
  unit?: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (v: number) => void;
  disabled?: boolean;
  accent?: string;
  decimals?: number;
}) {
  const pct = max > min ? ((value - min) / (max - min)) * 100 : 0;
  const dp = decimals ?? (Number.isInteger(step) ? 0 : 1);
  return (
    <div className={disabled ? 'opacity-50' : ''}>
      <div className="flex justify-between items-baseline text-[13px] text-ink-2 mb-1.5">
        <span>{label}</span>
        <span className="text-ink font-semibold tabular-nums">
          {value.toFixed(dp)} <span className="font-normal text-ink-3">{unit}</span>
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        aria-label={label}
        className="or-slider"
        style={{ ['--accent' as string]: accent, ['--fill' as string]: `${pct}%` }}
      />
    </div>
  );
}

/** Toggle switch — replaces native checkboxes. */
export function Toggle({
  checked,
  onChange,
  disabled,
  accent = '#0A6C7D',
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  accent?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="or-focus relative w-9 h-5 rounded-full border flex-shrink-0 transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed"
      style={{
        background: checked ? accent : '#D3DEE2',
        borderColor: checked ? accent : '#AFC0C7',
      }}
    >
      <span
        className="absolute top-0.5 left-0.5 w-3.5 h-3.5 rounded-full transition-transform duration-150"
        style={{
          transform: checked ? 'translateX(16px)' : 'translateX(0)',
          background: checked ? '#FFFFFF' : '#566C77',
        }}
      />
    </button>
  );
}

/** <select> wrapper with custom chevron. */
export function SelectBox({
  value,
  onChange,
  children,
  className = '',
}: {
  value: string;
  onChange: (v: string) => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className="relative">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`or-select w-full text-[13px] rounded-md px-3 py-2 pr-8 appearance-none cursor-pointer ${className}`}
      >
        {children}
      </select>
      <ChevronDown
        size={13}
        className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-3"
      />
    </div>
  );
}
