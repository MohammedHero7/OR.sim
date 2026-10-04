import { Copy, Trash2 } from 'lucide-react';
import {
  AIRWAY_ACTIONS,
  CONDITION_FIELDS,
  EVENT_TYPES,
  MED_GROUPS,
  OPERATORS,
  conditionField,
  doseUnit,
  suggestDose,
  withUnit,
} from '../../../data/scenarioAuthoring';
import { getMedById } from '../../../data/pharmacology';
import { PatientState, ScriptedEvent, TriggerOperator } from '../../../types';
import { Toggle } from '../../interventions/controls';
import { ClockInput, Field, NumberInput, Segmented, Select, TextInput } from './fields';
import { EventIcon } from './eventIcons';
import StatePatchEditor from './StatePatchEditor';
import { iconBtn } from './theme';

export default function EventEditor({ event, onChange, onDelete, onDuplicate, reference, weightKg, error }: {
  event: ScriptedEvent;
  onChange: (evt: ScriptedEvent) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  reference: PatientState;
  weightKg: number;
  error?: string;
}) {
  const meta = EVENT_TYPES[event.type];

  return (
    <div className="overflow-hidden rounded-lg border border-[rgba(148,196,189,0.16)] bg-[#0F1A1A]">
      <div
        className="flex items-center gap-3 border-b border-[rgba(148,196,189,0.1)] px-4 py-3"
        style={{ background: `linear-gradient(90deg, ${meta.color}14, transparent 70%)` }}
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-md" style={{ background: `${meta.color}22`, color: meta.color }}>
          <EventIcon type={event.type} size={15} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-[#E8F2F0]">{meta.label}</div>
          <div className="truncate text-[11px] text-[#6B8783]">{meta.description}</div>
        </div>
        <button type="button" className={iconBtn} onClick={onDuplicate} title="Duplicate (+15 s)" aria-label="Duplicate event">
          <Copy size={14} />
        </button>
        <button type="button" className={`${iconBtn} hover:!text-[#FF5A66]`} onClick={onDelete} title="Delete event" aria-label="Delete event">
          <Trash2 size={14} />
        </button>
      </div>

      <div className="space-y-5 p-4">
        {error && (
          <p className="rounded-md border border-[rgba(255,90,102,0.3)] bg-[rgba(255,90,102,0.08)] px-3 py-2 text-xs text-[#FF8A93]" role="alert">
            {error}
          </p>
        )}

        <Field
          label={event.type === 'trigger' ? 'Armed from' : 'Fires at'}
          hint={event.type === 'trigger' ? 'The trigger starts watching at this time (0:00 = from the start).' : 'Elapsed time after the case starts. You can also drag the marker.'}
        >
          <ClockInput ariaLabel="Event time" value={event.atSeconds} onChange={(s) => onChange({ ...event, atSeconds: s })} />
        </Field>

        {event.type === 'medication' && <MedicationFields event={event} onChange={onChange} weightKg={weightKg} />}
        {event.type === 'airway' && <AirwayFields event={event} onChange={onChange} />}

        {event.type === 'timed_state_change' && (
          <>
            <Field label="Log entry" htmlFor="sb-evt-label" hint="Written to the action log when it fires — describe what happened, not the numbers.">
              <TextInput
                id="sb-evt-label"
                value={event.label ?? ''}
                onChange={(e) => onChange({ ...event, label: e.target.value })}
                placeholder="e.g. Surgeon reports brisk bleeding from the IVC"
              />
            </Field>
            <Field label="Patient changes to">
              <StatePatchEditor
                patch={event.statePatch}
                onChange={(statePatch) => onChange({ ...event, statePatch })}
                reference={reference}
                emptyText="Nothing changes yet. Load a complication or add parameters below."
              />
            </Field>
          </>
        )}

        {event.type === 'trigger' && <TriggerFields event={event} onChange={onChange} reference={reference} />}
      </div>
    </div>
  );
}

function MedicationFields({ event, onChange, weightKg }: {
  event: Extract<ScriptedEvent, { type: 'medication' }>;
  onChange: (evt: ScriptedEvent) => void;
  weightKg: number;
}) {
  const med = getMedById(event.medId);
  const unit = doseUnit(med);
  const suggestion = suggestDose(med, weightKg);

  return (
    <>
      <Field label="Drug" htmlFor="sb-evt-med">
        <Select id="sb-evt-med" value={event.medId} invalid={!med} onChange={(medId) => onChange({ ...event, medId })}>
          <option value="">Choose a drug…</option>
          {MED_GROUPS.map((g) => (
            <optgroup key={g.category} label={g.label}>
              {g.meds.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </optgroup>
          ))}
        </Select>
      </Field>

      {med && (
        <div className="rounded-md border border-[rgba(51,197,232,0.2)] bg-[rgba(51,197,232,0.05)] px-3 py-2.5 text-xs">
          <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-[#9DB8B4]">
            <span>
              <span className="text-[#5E7A77]">Ref</span> {med.doseLabel}
            </span>
            <span>
              <span className="text-[#5E7A77]">Onset</span> {med.onset}s
            </span>
            <span>
              <span className="text-[#5E7A77]">Duration</span> {Math.round(med.duration / 60)} min
            </span>
          </div>
          {med.classLabel && <div className="mt-1 text-[#6B8783]">{med.classLabel}</div>}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field
          label="Dose"
          htmlFor="sb-evt-dose"
          hint={
            suggestion ? (
              <>
                {withUnit(suggestion.high !== suggestion.low ? `${suggestion.low}–${suggestion.high}` : suggestion.low, suggestion.unit)} for{' '}
                {weightKg} kg ·{' '}
                <button
                  type="button"
                  className="or-focus font-medium text-[#33C5E8] hover:text-[#7FDCF2]"
                  onClick={() => onChange({ ...event, dose: suggestion.low })}
                >
                  Use {withUnit(suggestion.low, suggestion.unit)}
                </button>
              </>
            ) : undefined
          }
        >
          <NumberInput id="sb-evt-dose" value={event.dose} min={0} step={unit === 'mcg' ? 10 : 1} unit={unit} onChange={(dose) => onChange({ ...event, dose })} />
        </Field>
        <Field label="Administration">
          <Segmented
            ariaLabel="Push speed"
            full
            value={event.speed}
            onChange={(speed) => onChange({ ...event, speed })}
            options={[
              { value: 'slow', label: 'Slow push' },
              { value: 'fast', label: 'Rapid push' },
            ]}
          />
        </Field>
      </div>
    </>
  );
}

function AirwayFields({ event, onChange }: {
  event: Extract<ScriptedEvent, { type: 'airway' }>;
  onChange: (evt: ScriptedEvent) => void;
}) {
  return (
    <div className="space-y-4">
      {(['Airway', 'Breathing', 'Circulation'] as const).map((group) => (
        <div key={group}>
          <div className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-[#5E7A77]">{group}</div>
          <div role="radiogroup" aria-label={group} className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {AIRWAY_ACTIONS.filter((a) => a.group === group).map((a) => {
              const active = event.action === a.id;
              return (
                <button
                  key={a.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onChange({ ...event, action: a.id })}
                  className={`or-focus rounded-md border px-3 py-2 text-left transition-colors ${
                    active
                      ? 'border-[#2FE08A] bg-[rgba(47,224,138,0.08)]'
                      : 'border-[rgba(148,196,189,0.12)] hover:border-[rgba(148,196,189,0.3)] hover:bg-[#121F1F]'
                  }`}
                >
                  <div className="text-sm text-[#E8F2F0]">{a.label}</div>
                  <div className="text-[11px] text-[#6B8783]">{a.detail}</div>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function TriggerFields({ event, onChange, reference }: {
  event: Extract<ScriptedEvent, { type: 'trigger' }>;
  onChange: (evt: ScriptedEvent) => void;
  reference: PatientState;
}) {
  const f = conditionField(event.conditionVital);
  const value = typeof event.conditionValue === 'boolean' ? Number(event.conditionValue) : event.conditionValue;
  return (
    <>
      <Field label="Log entry (optional)" htmlFor="sb-trg-label" hint="Written to the action log when the trigger fires.">
        <TextInput
          id="sb-trg-label"
          value={event.label ?? ''}
          onChange={(e) => onChange({ ...event, label: e.target.value })}
          placeholder="e.g. Hypoxic bradycardia"
        />
      </Field>

      <Field label="When">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_8.5rem]">
          <Select ariaLabel="Watched vital" value={event.conditionVital} onChange={(conditionVital) => onChange({ ...event, conditionVital })}>
            {CONDITION_FIELDS.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </Select>
          <Select
            ariaLabel="Comparison"
            value={event.conditionOperator}
            onChange={(op) => onChange({ ...event, conditionOperator: op as TriggerOperator })}
          >
            {OPERATORS.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </Select>
          <NumberInput ariaLabel="Threshold" value={value} unit={f?.unit} onChange={(conditionValue) => onChange({ ...event, conditionValue })} />
        </div>
      </Field>

      <label className="flex cursor-pointer items-center justify-between gap-3 rounded-md border border-[rgba(148,196,189,0.12)] px-3 py-2.5">
        <span>
          <span className="block text-sm text-[#C4D8D5]">Fire once</span>
          <span className="block text-[11px] text-[#6B8783]">
            {event.oneShot ? 'Applies the changes the first time the condition is met.' : 'Re-applies the changes whenever the condition holds.'}
          </span>
        </span>
        <Toggle checked={event.oneShot} onChange={(oneShot) => onChange({ ...event, oneShot })} accent="#B08CFF" />
      </label>

      <Field label="Then the patient changes to">
        <StatePatchEditor
          patch={event.statePatch}
          onChange={(statePatch) => onChange({ ...event, statePatch })}
          reference={reference}
          emptyText="Nothing happens yet. Add what the trigger does — e.g. HR 38 and rhythm bradycardia."
        />
      </Field>
    </>
  );
}
