import { X } from 'lucide-react';
import {
  COMPLICATIONS,
  FIELD_GROUP_LABELS,
  FLAG_FIELDS,
  NUMERIC_FIELDS,
  PatchKey,
  RHYTHMS,
  flagField,
  formatValue,
  numericField,
  patchEntries,
  pickPatchKeys,
  withUnit,
} from '../../../data/scenarioAuthoring';
import { PatientState } from '../../../types';
import { Toggle } from '../../interventions/controls';
import { NumberInput, Select } from './fields';
import { iconBtn } from './theme';

/** Edits a Partial<PatientState> as a list of "set X to Y" rows. `reference`
 *  is the state the change is applied on top of (used for defaults/hints). */
export default function StatePatchEditor({ patch, onChange, reference, emptyText }: {
  patch: Partial<PatientState>;
  onChange: (patch: Partial<PatientState>) => void;
  reference: PatientState;
  emptyText: string;
}) {
  const entries = patchEntries(patch);
  const used = new Set<string>(entries.map(([k]) => k));

  const setKey = (key: PatchKey, value: unknown) => onChange({ ...patch, [key]: value });
  const removeKey = (key: PatchKey) => {
    const next = { ...patch } as Record<string, unknown>;
    delete next[key];
    onChange(next as Partial<PatientState>);
  };
  const addKey = (key: string) => {
    if (!key) return;
    const ff = flagField(key);
    const value = ff ? !reference[ff.key] : (reference as unknown as Record<string, unknown>)[key];
    onChange({ ...patch, [key]: value });
  };

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-lg border border-[rgba(148,196,189,0.14)]">
        {entries.length === 0 ? (
          <p className="px-4 py-5 text-center text-xs text-[#5E7A77]">{emptyText}</p>
        ) : (
          <ul className="divide-y divide-[rgba(148,196,189,0.08)]">
            {entries.map(([key, value]) => (
              <li key={key} className="flex items-center gap-3 bg-[#0F1A1A] px-3 py-2">
                <PatchRow keyName={key} value={value} reference={reference} onChange={(v) => setKey(key, v)} />
                <button type="button" onClick={() => removeKey(key)} className={iconBtn} aria-label={`Remove ${key}`}>
                  <X size={14} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <Select compact className="min-w-[12rem] flex-1" ariaLabel="Add a parameter" value="" onChange={addKey}>
          <option value="">+ Add parameter…</option>
          {(['hemodynamics', 'respiratory', 'neuro', 'signs'] as const).map((g) => (
            <optgroup key={g} label={FIELD_GROUP_LABELS[g]}>
              {g === 'hemodynamics' && !used.has('rhythm') && <option value="rhythm">Rhythm</option>}
              {NUMERIC_FIELDS.filter((f) => f.group === g && !used.has(f.key)).map((f) => (
                <option key={f.key} value={f.key}>
                  {f.label}
                </option>
              ))}
            </optgroup>
          ))}
          <optgroup label="Airway & crises">
            {FLAG_FIELDS.filter((f) => !used.has(f.key)).map((f) => (
              <option key={f.key} value={f.key}>
                {f.label}
              </option>
            ))}
          </optgroup>
        </Select>
        <Select
          compact
          className="min-w-[12rem] flex-1"
          ariaLabel="Load a complication preset"
          value=""
          onChange={(id) => {
            const preset = COMPLICATIONS.find((c) => c.id === id);
            if (preset) onChange({ ...patch, ...pickPatchKeys(preset.patch) });
          }}
        >
          <option value="">Load from complication library…</option>
          {COMPLICATIONS.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </Select>
      </div>
    </div>
  );
}

function PatchRow({ keyName, value, reference, onChange }: {
  keyName: PatchKey;
  value: unknown;
  reference: PatientState;
  onChange: (v: unknown) => void;
}) {
  const nf = numericField(keyName);
  if (nf) {
    const ref = reference[nf.key];
    return (
      <>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm text-[#C4D8D5]">{nf.label}</div>
          <div className="font-mono text-[10px] text-[#566F6C]">from {withUnit(formatValue(nf, ref), nf.unit)}</div>
        </div>
        <NumberInput
          compact
          className="w-32"
          ariaLabel={`${nf.label} target`}
          value={typeof value === 'number' ? value : ref}
          min={nf.min}
          max={nf.max}
          step={nf.step}
          scale={nf.scale}
          unit={nf.unit}
          onChange={onChange}
        />
      </>
    );
  }
  if (keyName === 'rhythm') {
    return (
      <>
        <div className="min-w-0 flex-1 text-sm text-[#C4D8D5]">Rhythm</div>
        <Select compact className="w-56" ariaLabel="Rhythm" value={String(value)} onChange={onChange}>
          {RHYTHMS.map((r) => (
            <option key={r.id} value={r.id}>
              {r.label}
            </option>
          ))}
        </Select>
      </>
    );
  }
  const ff = flagField(keyName);
  return (
    <>
      <div className="min-w-0 flex-1 text-sm text-[#C4D8D5]">{ff?.label ?? keyName}</div>
      <span className="font-mono text-[10px] uppercase text-[#6B8783]">{value ? 'On' : 'Off'}</span>
      <Toggle checked={Boolean(value)} onChange={onChange} accent={ff?.group === 'crisis' ? '#FF5A66' : '#2FE08A'} />
    </>
  );
}
