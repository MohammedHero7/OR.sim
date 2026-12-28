import type { ReactNode } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Pencil } from 'lucide-react';
import {
  EVENT_TYPES,
  Issue,
  StepId,
  describeCriterion,
  describeEvent,
  formatClock,
  summarizePatch,
} from '../../../data/scenarioAuthoring';
import { CATEGORY_LABELS, CHANNELS, DIFFICULTY } from '../../../data/scenarioMeta';
import { DifficultyMeter, StepHeader } from './fields';
import { EventIcon } from './eventIcons';
import { btnGhost, cardCls } from './theme';
import { StepProps } from './types';

export default function ReviewStep({ draft, issues, onJump }: StepProps & {
  issues: Issue[];
  onJump: (step: StepId, eventId?: string) => void;
}) {
  const errors = issues.filter((i) => i.level === 'error');
  const warnings = issues.filter((i) => i.level === 'warning');
  const ch = CHANNELS[draft.category];
  const diff = DIFFICULTY[draft.difficulty];
  const p = draft.patientInfo;
  const sorted = [...draft.scriptedEvents].sort((a, b) => a.atSeconds - b.atSeconds);
  const hints = draft.hints.filter((h) => h.trim());

  return (
    <>
      <StepHeader
        eyebrow="Step 6 · Review"
        title="Check it over, then save"
        description="Saved scenarios appear in this group's library and can be attached to cases straight away. You can come back and edit at any time."
      />

      {/* Readiness */}
      <div
        className={`mb-6 rounded-lg border p-4 ${
          errors.length
            ? 'border-danger/40 bg-danger-soft'
            : 'border-accent/40 bg-accent-soft'
        }`}
      >
        <div className="flex items-center gap-2">
          {errors.length ? <AlertCircle size={16} className="text-danger" /> : <CheckCircle2 size={16} className="text-accent" />}
          <span className="text-sm font-semibold text-ink">
            {errors.length
              ? `${errors.length} ${errors.length === 1 ? 'issue needs' : 'issues need'} fixing before you can save`
              : warnings.length
                ? `Ready to save · ${warnings.length} ${warnings.length === 1 ? 'suggestion' : 'suggestions'}`
                : 'Ready to save'}
          </span>
        </div>
        {issues.length > 0 && (
          <ul className="mt-3 space-y-1">
            {[...errors, ...warnings].map((i, n) => (
              <li key={n}>
                <button
                  type="button"
                  onClick={() => onJump(i.step, i.eventId)}
                  className="or-focus group flex w-full items-start gap-2 rounded px-1.5 py-1 text-left text-xs hover:bg-sunken"
                >
                  {i.level === 'error' ? (
                    <AlertCircle size={13} className="mt-px flex-shrink-0 text-danger" />
                  ) : (
                    <AlertTriangle size={13} className="mt-px flex-shrink-0 text-warn" />
                  )}
                  <span className={i.level === 'error' ? 'text-danger' : 'text-warn'}>{i.message}</span>
                  <span className="ml-auto flex-shrink-0 text-ink-3 group-hover:text-ink-2">Fix →</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <SummaryCard title="Overview" onEdit={() => onJump('overview')} className="md:col-span-2">
          <div className="mb-1 flex flex-wrap items-center gap-3">
            <span className="text-[11px] uppercase tracking-wide" style={{ color: ch.color }}>
              {CATEGORY_LABELS[draft.category]}
            </span>
            <DifficultyMeter bars={diff.bars} color={diff.color} label={diff.label} />
          </div>
          <div className="font-display text-lg font-bold text-ink">{draft.name.trim() || <span className="text-ink-3">Untitled scenario</span>}</div>
          <p className="mt-1 text-sm leading-relaxed text-ink-3">{draft.description.trim() || 'No summary yet.'}</p>
        </SummaryCard>

        <SummaryCard title="Patient" onEdit={() => onJump('patient')}>
          <div className="text-sm text-ink">{p.name.trim() || 'Patient'}</div>
          <div className="mt-0.5 tabular-nums text-xs text-ink-2">
            {p.age}y · {p.weight}kg · {p.height}cm · ASA {['I', 'II', 'III', 'IV', 'V'][p.asa - 1]}
          </div>
          <div className="mt-1 text-xs text-ink-3">{p.procedure.trim() || 'Procedure not set'}</div>
          <div className="mt-1 text-xs text-ink-3">Allergies: {p.allergies.length ? p.allergies.join(', ') : 'none recorded'}</div>
        </SummaryCard>

        <SummaryCard title="Starting state" onEdit={() => onJump('baseline')}>
          <p className="text-sm text-ink-2">
            {Object.keys(draft.initialState).length ? summarizePatch(draft.initialState, 12) : 'Simulator defaults — healthy adult on room air.'}
          </p>
        </SummaryCard>

        <SummaryCard title={`Timeline · ${sorted.length} ${sorted.length === 1 ? 'event' : 'events'}`} onEdit={() => onJump('timeline')} className="md:col-span-2">
          {sorted.length === 0 ? (
            <p className="text-sm text-ink-3">No scripted events.</p>
          ) : (
            <ol className="space-y-1.5">
              {sorted.map((e) => {
                const { title, detail } = describeEvent(e);
                const color = EVENT_TYPES[e.type].color;
                return (
                  <li key={e.id} className="flex items-center gap-3 text-sm">
                    <span className="w-10 tabular-nums text-xs text-ink-2">{formatClock(e.atSeconds)}</span>
                    <span style={{ color }}>
                      <EventIcon type={e.type} size={13} />
                    </span>
                    <span className="text-ink">{title}</span>
                    <span className="truncate text-xs text-ink-3">{detail}</span>
                  </li>
                );
              })}
            </ol>
          )}
        </SummaryCard>

        <SummaryCard title="Objectives" onEdit={() => onJump('objectives')}>
          {draft.successCriteria.children.length === 0 ? (
            <p className="text-sm text-ink-3">Pass if the patient survives.</p>
          ) : (
            <>
              <p className="mb-1 text-xs text-ink-3">Pass when {draft.successCriteria.type === 'all_of' ? 'all' : 'any'} of:</p>
              <ul className="list-inside list-disc space-y-0.5 text-sm text-ink-2">
                {draft.successCriteria.children.map((c, i) => (
                  <li key={i}>{describeCriterion(c)}</li>
                ))}
              </ul>
            </>
          )}
        </SummaryCard>

        <SummaryCard title={`Hints · ${hints.length}`} onEdit={() => onJump('objectives')}>
          {hints.length === 0 ? (
            <p className="text-sm text-ink-3">No hints.</p>
          ) : (
            <ol className="list-inside list-decimal space-y-0.5 text-sm text-warn">
              {hints.map((h, i) => (
                <li key={i}>{h}</li>
              ))}
            </ol>
          )}
        </SummaryCard>
      </div>
    </>
  );
}

function SummaryCard({ title, onEdit, children, className = '' }: {
  title: string;
  onEdit: () => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`${cardCls} p-4 ${className}`}>
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[11px] uppercase tracking-wide text-ink-3">{title}</span>
        <button type="button" onClick={onEdit} className={btnGhost}>
          <Pencil size={11} /> Edit
        </button>
      </div>
      {children}
    </div>
  );
}
