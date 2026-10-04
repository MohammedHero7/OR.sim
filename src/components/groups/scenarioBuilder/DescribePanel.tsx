import { useMemo, useState } from 'react';
import { ArrowRight, Dices, Sparkles } from 'lucide-react';
import { CATEGORY_LABELS, CATEGORY_ORDER } from '../../../data/scenarioMeta';
import { MED_GROUPS, STARTING_PHASES, ScenarioDraft } from '../../../data/scenarioAuthoring';
import {
  CaseSpec,
  EXAMPLE_PROMPTS,
  ParsedCase,
  PLAYBOOKS,
  PhaseId,
  SpecKey,
  buildDraft,
  categoryOf,
  parseCaseDescription,
  randomSpec,
  resolveSpec,
} from '../../../data/scenarioGenerator';
import { ClockInput, Field, NumberInput, Segmented, Select, TextArea, TextInput } from './fields';
import { btnGhost, btnPrimary, btnSecondary } from './theme';

const DETECTED = <span className="text-[#2FE08A]">● from text</span>;

/** Free, offline "describe it and we'll draft it" generator. */
export default function DescribePanel({ onPick, autoFocus, highlight }: {
  onPick: (draft: ScenarioDraft) => void;
  autoFocus?: boolean;
  highlight?: boolean;
}) {
  const [text, setText] = useState('');
  const [overrides, setOverrides] = useState<Partial<CaseSpec>>({});
  const parsed = useMemo(() => parseCaseDescription(text), [text]);
  const spec = useMemo(() => resolveSpec(parsed, overrides), [parsed, overrides]);
  const draft = useMemo(() => buildDraft(spec, text), [spec, text]);

  const set = <K extends SpecKey>(k: K, v: CaseSpec[K]) => setOverrides((o) => ({ ...o, [k]: v }));
  const fromText = (k: keyof ParsedCase) => (overrides[k] === undefined && parsed[k] !== null ? DETECTED : undefined);
  const generate = () => {
    if (draft) onPick(draft);
  };

  const counts = draft
    ? {
        events: draft.scriptedEvents.filter((e) => e.type !== 'trigger').length,
        triggers: draft.scriptedEvents.filter((e) => e.type === 'trigger').length,
        objectives: draft.successCriteria.children.length,
        hints: draft.hints.length,
      }
    : null;

  return (
    <section
      className={`rounded-lg border p-5 transition-shadow ${
        highlight ? 'border-[rgba(176,140,255,0.55)] shadow-[0_0_0_3px_rgba(176,140,255,0.12)]' : 'border-[rgba(176,140,255,0.3)]'
      }`}
      style={{ background: 'linear-gradient(135deg, rgba(176,140,255,0.08), rgba(15,26,26,0.9) 45%)' }}
    >
      <div className="flex flex-wrap items-start gap-3">
        <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-[rgba(176,140,255,0.15)] text-[#B08CFF]">
          <Sparkles size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-base font-bold text-[#E8F2F0]">Describe the case</h3>
            <span className="rounded-sm bg-[rgba(47,224,138,0.12)] px-1.5 py-0.5 font-mono text-[9px] tracking-wider text-[#2FE08A]">FREE · WORKS OFFLINE</span>
          </div>
          <p className="mt-0.5 text-sm leading-relaxed text-[#7E9A96]">
            Write it the way you'd brief a colleague. The generator drafts the patient, timeline, escalation triggers, pass criteria and
            hints from the simulator's clinical library — you review everything before saving.
          </p>
        </div>
      </div>

      <TextArea
        className="mt-4"
        rows={3}
        autoFocus={autoFocus}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            generate();
          }
        }}
        aria-label="Case description"
        placeholder="e.g. 68-year-old woman for hip replacement develops anaphylaxis 2 minutes after rocuronium. Advanced."
      />
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] text-[#5E7A77]">Try:</span>
        {EXAMPLE_PROMPTS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => {
              setText(p);
              setOverrides({});
            }}
            className="or-focus max-w-[18rem] truncate rounded border border-[rgba(148,196,189,0.16)] px-2 py-0.5 text-[11px] text-[#7E9A96] transition-colors hover:border-[rgba(176,140,255,0.45)] hover:text-[#C4D8D5]"
            title={p}
          >
            {p}
          </button>
        ))}
      </div>

      {/* What the generator understood — every field is editable */}
      <div className="mt-5 rounded-lg border border-[rgba(148,196,189,0.12)] bg-[#0B1515] p-4">
        <div className="mb-3 flex items-center justify-between">
          <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#5E7A77]">What will be built</span>
          {Object.keys(overrides).length > 0 && (
            <button type="button" className={btnGhost} onClick={() => setOverrides({})}>
              Reset edits
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Complication" aside={fromText('crisisId')} className="sm:col-span-2">
            <Select
              ariaLabel="Complication"
              value={spec.crisisId ?? ''}
              invalid={!spec.crisisId && text.trim().length > 0}
              onChange={(v) => set('crisisId', v || null)}
            >
              <option value="">{text.trim() ? 'Not recognised — choose one…' : 'Choose a complication…'}</option>
              {CATEGORY_ORDER.map((cat) => {
                const items = PLAYBOOKS.filter((p) => categoryOf(p.id) === cat);
                return items.length ? (
                  <optgroup key={cat} label={CATEGORY_LABELS[cat]}>
                    {items.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </optgroup>
                ) : null;
              })}
            </Select>
          </Field>
          <Field label="Difficulty" aside={fromText('difficulty')} className="sm:col-span-2">
            <Segmented
              ariaLabel="Difficulty"
              full
              value={spec.difficulty}
              onChange={(v) => set('difficulty', v)}
              options={[
                { value: 'beginner', label: 'Beginner' },
                { value: 'intermediate', label: 'Intermediate' },
                { value: 'advanced', label: 'Advanced' },
              ]}
            />
          </Field>

          <Field label="Starts" aside={fromText('phase')} className="sm:col-span-2">
            <Select ariaLabel="Starting phase" value={spec.phase} onChange={(v) => set('phase', v as PhaseId)}>
              {STARTING_PHASES.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Crisis at" aside={fromText('onset')}>
            <ClockInput ariaLabel="Crisis onset" value={spec.onset} onChange={(v) => set('onset', v)} />
          </Field>
          <Field label="After drug" aside={fromText('triggerDrugId')}>
            <Select ariaLabel="Precipitating drug" value={spec.triggerDrugId ?? ''} onChange={(v) => set('triggerDrugId', v || null)}>
              <option value="">{spec.triggerText ? `None (mentions ${spec.triggerText})` : 'None'}</option>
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

          <Field label="Age" aside={fromText('age')}>
            <NumberInput ariaLabel="Age" value={spec.age} min={1} max={110} unit="yrs" onChange={(v) => set('age', Math.round(v))} />
          </Field>
          <Field label="Sex" aside={fromText('sex')}>
            <Segmented
              ariaLabel="Sex"
              full
              value={spec.sex}
              onChange={(v) => set('sex', v)}
              options={[
                { value: 'female', label: 'F' },
                { value: 'male', label: 'M' },
              ]}
            />
          </Field>
          <Field label="Weight" aside={fromText('weight')}>
            <NumberInput ariaLabel="Weight" value={spec.weight} min={20} max={300} step={0.5} unit="kg" onChange={(v) => set('weight', v)} />
          </Field>
          <Field label="ASA" aside={fromText('asa')}>
            <Select ariaLabel="ASA" value={String(spec.asa)} onChange={(v) => set('asa', Number(v) as CaseSpec['asa'])}>
              {['I', 'II', 'III', 'IV', 'V'].map((r, i) => (
                <option key={r} value={i + 1}>
                  ASA {r}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Procedure" aside={fromText('procedure')} className="sm:col-span-2 lg:col-span-4">
            <TextInput aria-label="Procedure" value={spec.procedure} onChange={(e) => set('procedure', e.target.value)} />
          </Field>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <p className="min-w-0 flex-1 text-xs text-[#6B8783]">
          {counts ? (
            <>
              Creates {counts.events} timed {counts.events === 1 ? 'event' : 'events'}, {counts.triggers} escalation{' '}
              {counts.triggers === 1 ? 'trigger' : 'triggers'}, {counts.objectives} {counts.objectives === 1 ? 'objective' : 'objectives'} and{' '}
              {counts.hints} hints. <span className="text-[#566F6C]">Ctrl/⌘ Enter to generate.</span>
            </>
          ) : (
            'Describe the case above, or pick a complication to get started.'
          )}
        </p>
        <button
          type="button"
          className={btnSecondary}
          onClick={() => {
            const d = buildDraft(randomSpec(), String(Date.now()));
            if (d) onPick(d);
          }}
        >
          <Dices size={14} /> Surprise me
        </button>
        <button type="button" className={btnPrimary} disabled={!draft} onClick={generate}>
          Generate scenario <ArrowRight size={14} />
        </button>
      </div>
    </section>
  );
}
