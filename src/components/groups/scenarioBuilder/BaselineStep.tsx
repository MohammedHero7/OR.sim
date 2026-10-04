import { RotateCcw } from 'lucide-react';
import {
  BASELINE,
  COMPLICATIONS,
  FIELD_GROUP_LABELS,
  FLAG_FIELDS,
  FieldGroup,
  NUMERIC_FIELDS,
  NumericField,
  RHYTHMS,
  STARTING_PHASES,
  diffFromBaseline,
  formatValue,
  withUnit,
} from '../../../data/scenarioAuthoring';
import { CHANNELS } from '../../../data/scenarioMeta';
import { PatientState } from '../../../types';
import { Toggle } from '../../interventions/controls';
import { NumberInput, Section, Select, StepHeader } from './fields';
import { btnGhost, cardCls } from './theme';
import { StepProps } from './types';

const GROUP_ORDER: FieldGroup[] = ['hemodynamics', 'respiratory', 'neuro', 'signs'];

const sameState = (a: Partial<PatientState>, b: Partial<PatientState>) => {
  const ka = Object.keys(a);
  const rb = b as Record<string, unknown>;
  return ka.length === Object.keys(b).length && ka.every((k) => (a as Record<string, unknown>)[k] === rb[k]);
};

export default function BaselineStep({ draft, setDraft }: StepProps) {
  const start: PatientState = { ...BASELINE, ...draft.initialState };
  const changedCount = Object.keys(diffFromBaseline(draft.initialState)).length;

  const setKey = (key: keyof PatientState, value: unknown) =>
    setDraft((d) => ({ ...d, initialState: diffFromBaseline({ ...d.initialState, [key]: value }) }));
  const reset = (key: keyof PatientState) =>
    setDraft((d) => {
      const next = { ...d.initialState } as Record<string, unknown>;
      delete next[key];
      return { ...d, initialState: next as Partial<PatientState> };
    });

  return (
    <>
      <StepHeader
        eyebrow="Step 3 · Starting state"
        title="How does the patient look at 0:00?"
        description="Anything you leave untouched uses the simulator's normal values. Use the timeline for changes that happen after the case starts."
        action={
          changedCount > 0 && (
            <button type="button" className={btnGhost} onClick={() => setDraft((d) => ({ ...d, initialState: {} }))}>
              <RotateCcw size={12} /> Reset all ({changedCount} changed)
            </button>
          )
        }
      />

      <Section title="Phase of care" description="A quick starting point — replaces the current starting state.">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {STARTING_PHASES.map((phase) => {
            const active = sameState(diffFromBaseline(draft.initialState), diffFromBaseline(phase.patch));
            return (
              <button
                key={phase.id}
                type="button"
                aria-pressed={active}
                onClick={() => setDraft((d) => ({ ...d, initialState: diffFromBaseline(phase.patch) }))}
                className={`or-focus rounded-lg border p-3 text-left transition-colors ${
                  active
                    ? 'border-[#2FE08A] bg-[rgba(47,224,138,0.07)]'
                    : 'border-[rgba(148,196,189,0.12)] bg-[#0F1A1A] hover:border-[rgba(148,196,189,0.3)]'
                }`}
              >
                <div className="text-sm font-semibold text-[#E8F2F0]">{phase.label}</div>
                <div className="text-[11px] text-[#6B8783]">{phase.description}</div>
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <span className="text-xs text-[#7E9A96]">Open mid-crisis:</span>
          <Select
            compact
            className="w-64"
            ariaLabel="Apply a starting problem"
            value=""
            onChange={(id) => {
              const preset = COMPLICATIONS.find((c) => c.id === id);
              if (preset) setDraft((d) => ({ ...d, initialState: diffFromBaseline({ ...d.initialState, ...preset.patch }) }));
            }}
          >
            <option value="">Apply a starting problem…</option>
            {COMPLICATIONS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label} — {c.description}
              </option>
            ))}
          </Select>
        </div>
      </Section>

      {GROUP_ORDER.map((group) => (
        <Section key={group} title={FIELD_GROUP_LABELS[group]}>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {group === 'hemodynamics' && (
              <div className={`${cardCls} p-3 sm:col-span-2`}>
                <ParamLabel label="Rhythm" changed={start.rhythm !== BASELINE.rhythm} onReset={() => reset('rhythm')} resetTo={RHYTHMS[0].short} />
                <Select ariaLabel="Starting rhythm" value={start.rhythm} onChange={(v) => setKey('rhythm', v)}>
                  {RHYTHMS.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                </Select>
              </div>
            )}
            {NUMERIC_FIELDS.filter((f) => f.group === group).map((f) => (
              <VitalControl
                key={f.key}
                field={f}
                value={start[f.key]}
                baseline={BASELINE[f.key]}
                onChange={(v) => setKey(f.key, v)}
                onReset={() => reset(f.key)}
              />
            ))}
          </div>
        </Section>
      ))}

      <Section title="Airway, ventilation & active crises">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {FLAG_FIELDS.map((f) => {
            const on = Boolean(start[f.key]);
            const accent = f.group === 'crisis' ? '#FF5A66' : '#2FE08A';
            return (
              <label
                key={f.key}
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2.5 transition-colors ${
                  on ? 'border-[rgba(148,196,189,0.3)] bg-[#121F1F]' : 'border-[rgba(148,196,189,0.12)] bg-[#0F1A1A]'
                }`}
              >
                <span className="text-sm text-[#C4D8D5]">{f.label}</span>
                <Toggle checked={on} onChange={(v) => setKey(f.key, v)} accent={accent} />
              </label>
            );
          })}
        </div>
      </Section>
    </>
  );
}

function ParamLabel({ label, changed, onReset, resetTo }: { label: string; changed: boolean; onReset: () => void; resetTo: string }) {
  return (
    <div className="mb-2 flex h-5 items-center justify-between">
      <span className="flex items-center gap-1.5 text-xs font-medium text-[#9DB8B4]">
        {label}
        {changed && <span className="h-1.5 w-1.5 rounded-full bg-[#F5B83D]" title="Changed from normal" />}
      </span>
      {changed && (
        <button type="button" onClick={onReset} className="or-focus flex items-center gap-1 rounded px-1 text-[10px] text-[#6B8783] hover:text-[#E8F2F0]" title={`Reset to ${resetTo}`}>
          <RotateCcw size={10} /> {resetTo}
        </button>
      )}
    </div>
  );
}

function VitalControl({ field, value, baseline, onChange, onReset }: {
  field: NumericField;
  value: number;
  baseline: number;
  onChange: (v: number) => void;
  onReset: () => void;
}) {
  const accent = field.color ?? CHANNELS.routine.color;
  const pct = ((value - field.min) / (field.max - field.min)) * 100;
  return (
    <div className={`${cardCls} p-3`}>
      <ParamLabel
        label={field.label}
        changed={value !== baseline}
        onReset={onReset}
        resetTo={withUnit(formatValue(field, baseline), field.unit)}
      />
      <div className="flex items-center gap-3">
        <input
          type="range"
          aria-label={field.label}
          min={field.min}
          max={field.max}
          step={field.step}
          value={value}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          className="or-slider flex-1"
          style={{ ['--accent' as string]: accent, ['--fill' as string]: `${Math.max(0, Math.min(100, pct))}%` }}
        />
        <NumberInput
          compact
          className="w-[7.5rem]"
          ariaLabel={`${field.label} value`}
          value={value}
          min={field.min}
          max={field.max}
          step={field.step}
          scale={field.scale}
          unit={field.unit}
          onChange={onChange}
        />
      </div>
    </div>
  );
}
