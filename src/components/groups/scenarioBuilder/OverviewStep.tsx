import { CATEGORY_LABELS, CATEGORY_ORDER, CHANNELS, DIFFICULTY } from '../../../data/scenarioMeta';
import { Scenario } from '../../../types';
import { DifficultyMeter, Field, Section, StepHeader, TextArea, TextInput, Trace } from './fields';
import { StepProps } from './types';

const CATEGORY_BLURBS: Record<keyof typeof CATEGORY_LABELS, string> = {
  routine: 'Standard anaesthetic workflow',
  airway: 'Oxygenation & ventilation',
  cardiovascular: 'Rhythm, pressure & perfusion',
  metabolic: 'Temperature, electrolytes, glucose',
  neuro: 'Consciousness, blocks, toxicity',
};

const DIFFICULTY_BLURBS: Record<Scenario['difficulty'], string> = {
  beginner: 'One clear problem with obvious cues. Suitable for early trainees.',
  intermediate: 'Requires recognition and prioritisation under moderate time pressure.',
  advanced: 'Time-critical crisis, evolving physiology, multiple simultaneous tasks.',
};

export default function OverviewStep({ draft, setDraft, showErrors }: StepProps) {
  const nameError = showErrors && !draft.name.trim() ? 'A name is required' : null;

  return (
    <>
      <StepHeader
        eyebrow="Step 1 · Overview"
        title="What is this case about?"
        description="The name and summary appear on the case card trainees pick from, so lead with the clinical problem."
      />

      <Section title="Case details">
        <div className="space-y-4">
          <Field label="Scenario name" htmlFor="sb-name" error={nameError} aside={`${draft.name.length}/80`}>
            <TextInput
              id="sb-name"
              autoFocus
              maxLength={80}
              value={draft.name}
              invalid={!!nameError}
              onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
              placeholder="e.g. Post-induction anaphylaxis"
            />
          </Field>
          <Field
            label="Summary"
            htmlFor="sb-desc"
            aside={`${draft.description.length}/600`}
            hint="Set the scene in one or two sentences: what has just happened and what the trainee walks in to."
          >
            <TextArea
              id="sb-desc"
              rows={4}
              maxLength={600}
              value={draft.description}
              onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
              placeholder="e.g. Cefazolin given two minutes after induction. BP falls to 60/30, peak pressures climb and the patient is flushed."
            />
          </Field>
        </div>
      </Section>

      <Section title="Clinical system" description="Sets the case's monitor channel colour and where it is filed in the library.">
        <div role="radiogroup" aria-label="Clinical system" className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {CATEGORY_ORDER.map((cat) => {
            const ch = CHANNELS[cat];
            const active = draft.category === cat;
            return (
              <button
                key={cat}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setDraft((d) => ({ ...d, category: cat }))}
                className="or-focus relative overflow-hidden rounded-lg border p-3 text-left transition-colors"
                style={{
                  borderColor: active ? ch.color : 'rgba(148,196,189,0.12)',
                  backgroundColor: active ? `${ch.dim}0.08)` : '#0F1A1A',
                }}
              >
                <Trace path={ch.path} color={ch.color} dim={ch.dim} className={`mb-2 h-5 w-full ${active ? '' : 'opacity-50'}`} />
                <div className="text-sm font-semibold text-[#E8F2F0]">{CATEGORY_LABELS[cat]}</div>
                <div className="text-[11px] text-[#6B8783]">{CATEGORY_BLURBS[cat]}</div>
              </button>
            );
          })}
        </div>
      </Section>

      <Section title="Difficulty">
        <div role="radiogroup" aria-label="Difficulty" className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {(Object.keys(DIFFICULTY) as Scenario['difficulty'][]).map((level) => {
            const meta = DIFFICULTY[level];
            const active = draft.difficulty === level;
            return (
              <button
                key={level}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setDraft((d) => ({ ...d, difficulty: level }))}
                className="or-focus rounded-lg border p-3 text-left transition-colors"
                style={{
                  borderColor: active ? meta.color : 'rgba(148,196,189,0.12)',
                  backgroundColor: active ? `${meta.color}12` : '#0F1A1A',
                }}
              >
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-sm font-semibold capitalize text-[#E8F2F0]">{level}</span>
                  <DifficultyMeter bars={meta.bars} color={meta.color} />
                </div>
                <p className="text-[11px] leading-relaxed text-[#6B8783]">{DIFFICULTY_BLURBS[level]}</p>
              </button>
            );
          })}
        </div>
      </Section>
    </>
  );
}
