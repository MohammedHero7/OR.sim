import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Info, Lightbulb, Plus, Syringe, Target, Wind, X } from 'lucide-react';
import {
  AIRWAY_ACTIONS,
  CONDITION_FIELDS,
  MED_GROUPS,
  OPERATORS,
  conditionField,
  describeCriterion,
} from '../../../data/scenarioAuthoring';
import { SuccessCriterion, TriggerOperator } from '../../../types';
import { NumberInput, Section, Segmented, Select, StepHeader, TextInput } from './fields';
import { btnSecondary, iconBtn } from './theme';
import { StepProps } from './types';

const CUSTOM = '__custom__';

export default function ObjectivesStep({ draft, setDraft, showErrors }: StepProps) {
  const criteria = draft.successCriteria;
  // Criteria have no ids; keep stable row keys alongside them so per-row UI
  // state survives deletions.
  const keys = useRef<string[]>([]);
  while (keys.current.length < criteria.children.length) keys.current.push(crypto.randomUUID());
  keys.current.length = criteria.children.length;

  const setChildren = (children: SuccessCriterion[]) =>
    setDraft((d) => ({ ...d, successCriteria: { ...d.successCriteria, children } }));
  const removeAt = (i: number) => {
    keys.current.splice(i, 1);
    setChildren(criteria.children.filter((_, j) => j !== i));
  };
  const updateAt = (i: number, c: SuccessCriterion) => setChildren(criteria.children.map((x, j) => (j === i ? c : x)));
  const add = (c: SuccessCriterion) => setChildren([...criteria.children, c]);

  return (
    <>
      <StepHeader
        eyebrow="Step 5 · Objectives"
        title="What does a good performance look like?"
        description="Objectives are checked when the trainee ends the case. Hints are offered on the case card for anyone who gets stuck."
      />

      <Section
        title="Pass criteria"
        description="Combine physiological targets with the key actions you expect."
        action={
          <Segmented
            ariaLabel="Combine objectives"
            value={criteria.type}
            onChange={(type) => setDraft((d) => ({ ...d, successCriteria: { ...d.successCriteria, type } }))}
            options={[
              { value: 'all_of', label: 'Meet all' },
              { value: 'any_of', label: 'Meet any' },
            ]}
          />
        }
      >
        {criteria.children.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[rgba(148,196,189,0.2)] px-5 py-6 text-center text-xs text-[#6B8783]">
            No objectives yet — without any, the case passes as long as the patient survives.
          </div>
        ) : (
          <ol className="space-y-2">
            {criteria.children.map((c, i) => (
              <li key={keys.current[i]} className="flex items-start gap-3 rounded-lg border border-[rgba(148,196,189,0.12)] bg-[#0F1A1A] p-3">
                <span className="mt-2 w-5 flex-shrink-0 text-center font-mono text-[11px] text-[#5E7A77]">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <ObjectiveRow criterion={c} onChange={(next) => updateAt(i, next)} showErrors={showErrors} />
                </div>
                <button type="button" className={`${iconBtn} mt-1`} onClick={() => removeAt(i)} aria-label={`Remove objective ${i + 1}`}>
                  <X size={14} />
                </button>
              </li>
            ))}
          </ol>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className={btnSecondary} onClick={() => add({ type: 'vital_reaches', vital: 'spo2', operator: '>=', value: 94 })}>
            <Target size={13} className="text-[#33C5E8]" /> Vital target
          </button>
          <button type="button" className={btnSecondary} onClick={() => add({ type: 'medication_given', medId: '' })}>
            <Syringe size={13} className="text-[#33C5E8]" /> Drug given
          </button>
          <button type="button" className={btnSecondary} onClick={() => add({ type: 'action_performed', actionFragment: '' })}>
            <Wind size={13} className="text-[#2FE08A]" /> Action performed
          </button>
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-[11px] text-[#566F6C]">
          <Info size={12} /> The case always fails if the patient arrests or dies.
        </p>
      </Section>

      <HintsEditor hints={draft.hints} onChange={(hints) => setDraft((d) => ({ ...d, hints }))} />
    </>
  );
}

function ObjectiveRow({ criterion: c, onChange, showErrors }: {
  criterion: SuccessCriterion;
  onChange: (c: SuccessCriterion) => void;
  showErrors: boolean;
}) {
  if (c.type === 'vital_reaches') {
    const f = c.vital ? conditionField(c.vital) : undefined;
    return (
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_8.5rem]">
        <Select ariaLabel="Vital" value={String(c.vital ?? '')} onChange={(v) => onChange({ ...c, vital: v as SuccessCriterion['vital'] })}>
          {CONDITION_FIELDS.map((cf) => (
            <option key={cf.key} value={cf.key}>
              {cf.label}
            </option>
          ))}
        </Select>
        <Select ariaLabel="Comparison" value={c.operator ?? '>='} onChange={(op) => onChange({ ...c, operator: op as TriggerOperator })}>
          {OPERATORS.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </Select>
        <NumberInput ariaLabel="Target value" value={typeof c.value === 'number' ? c.value : Number(c.value ?? 0)} unit={f?.unit} onChange={(value) => onChange({ ...c, value })} />
      </div>
    );
  }

  if (c.type === 'medication_given') {
    return (
      <div className="flex items-center gap-2">
        <span className="flex-shrink-0 text-xs text-[#7E9A96]">Trainee gives</span>
        <Select className="flex-1" ariaLabel="Drug" value={c.medId ?? ''} invalid={showErrors && !c.medId} onChange={(medId) => onChange({ ...c, medId })}>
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
      </div>
    );
  }

  if (c.type === 'action_performed') {
    return <ActionObjective criterion={c} onChange={onChange} showErrors={showErrors} />;
  }

  // Nested groups come from imported / AI-generated scenarios; keep them intact.
  return <p className="py-1.5 text-sm text-[#9DB8B4]">{describeCriterion(c)} <span className="text-[11px] text-[#5E7A77]">(imported group)</span></p>;
}

function ActionObjective({ criterion: c, onChange, showErrors }: {
  criterion: SuccessCriterion;
  onChange: (c: SuccessCriterion) => void;
  showErrors: boolean;
}) {
  const known = AIRWAY_ACTIONS.some((a) => a.logFragment === c.actionFragment);
  const [custom, setCustom] = useState(!known && !!c.actionFragment);
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <span className="flex-shrink-0 text-xs text-[#7E9A96]">Trainee performs</span>
        <Select
          className="flex-1"
          ariaLabel="Action"
          invalid={showErrors && !c.actionFragment}
          value={custom ? CUSTOM : c.actionFragment ?? ''}
          onChange={(v) => {
            if (v === CUSTOM) {
              setCustom(true);
              onChange({ ...c, actionFragment: '' });
            } else {
              setCustom(false);
              onChange({ ...c, actionFragment: v });
            }
          }}
        >
          <option value="">Choose an action…</option>
          {(['Airway', 'Breathing', 'Circulation'] as const).map((g) => (
            <optgroup key={g} label={g}>
              {AIRWAY_ACTIONS.filter((a) => a.group === g).map((a) => (
                <option key={a.id} value={a.logFragment}>
                  {a.label}
                </option>
              ))}
            </optgroup>
          ))}
          <option value={CUSTOM}>Custom — match action-log text…</option>
        </Select>
      </div>
      {custom && (
        <TextInput
          value={c.actionFragment ?? ''}
          onChange={(e) => onChange({ ...c, actionFragment: e.target.value })}
          placeholder='Text that appears in the action log, e.g. "fluid bolus"'
          invalid={showErrors && !c.actionFragment?.trim()}
        />
      )}
    </div>
  );
}

function HintsEditor({ hints, onChange }: { hints: string[]; onChange: (h: string[]) => void }) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const [focusIndex, setFocusIndex] = useState<number | null>(null);

  useEffect(() => {
    if (focusIndex === null) return;
    refs.current[focusIndex]?.focus();
    setFocusIndex(null);
  }, [focusIndex, hints.length]);

  const insertAt = (i: number) => {
    onChange([...hints.slice(0, i), '', ...hints.slice(i)]);
    setFocusIndex(i);
  };
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= hints.length) return;
    const next = [...hints];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };

  return (
    <Section title="Hints" description="Ordered from gentle nudge to explicit instruction. Press Enter to add the next one.">
      {hints.length > 0 && (
        <ol className="mb-3 space-y-1.5">
          {hints.map((h, i) => (
            <li key={i} className="flex items-center gap-2">
              <Lightbulb size={13} className="flex-shrink-0 text-[#D8C089]" />
              <TextInput
                ref={(el) => {
                  refs.current[i] = el;
                }}
                value={h}
                onChange={(e) => onChange(hints.map((x, j) => (j === i ? e.target.value : x)))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    insertAt(i + 1);
                  } else if (e.key === 'Backspace' && !h && hints.length > 0) {
                    e.preventDefault();
                    onChange(hints.filter((_, j) => j !== i));
                    setFocusIndex(Math.max(0, i - 1));
                  }
                }}
                placeholder={i === 0 ? 'e.g. Check the capnograph shape' : 'Next hint'}
                aria-label={`Hint ${i + 1}`}
              />
              <button type="button" className={iconBtn} onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move hint up">
                <ArrowUp size={13} />
              </button>
              <button type="button" className={iconBtn} onClick={() => move(i, 1)} disabled={i === hints.length - 1} aria-label="Move hint down">
                <ArrowDown size={13} />
              </button>
              <button type="button" className={iconBtn} onClick={() => onChange(hints.filter((_, j) => j !== i))} aria-label={`Remove hint ${i + 1}`}>
                <X size={13} />
              </button>
            </li>
          ))}
        </ol>
      )}
      <button type="button" className={btnSecondary} onClick={() => insertAt(hints.length)}>
        <Plus size={13} /> Add hint
      </button>
    </Section>
  );
}
