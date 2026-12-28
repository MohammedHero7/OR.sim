import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  FileText,
  HeartPulse,
  LayoutTemplate,
  Stethoscope,
  Target,
  User,
  X,
} from 'lucide-react';
import { CustomScenario } from '../../types';
import { saveCustomScenario } from '../../lib/customScenarios';
import {
  ScenarioDraft,
  StepId,
  blankDraft,
  draftFromCustom,
  draftToCustom,
  validateDraft,
} from '../../data/scenarioAuthoring';
import TemplateGallery from './scenarioBuilder/TemplateGallery';
import OverviewStep from './scenarioBuilder/OverviewStep';
import PatientStep from './scenarioBuilder/PatientStep';
import BaselineStep from './scenarioBuilder/BaselineStep';
import TimelineStep from './scenarioBuilder/TimelineStep';
import ObjectivesStep from './scenarioBuilder/ObjectivesStep';
import ReviewStep from './scenarioBuilder/ReviewStep';
import PreviewPanel from './scenarioBuilder/PreviewPanel';
import { DraftUpdater } from './scenarioBuilder/types';
import { btnDanger, btnGhost, btnPrimary, btnSecondary, eyebrowCls, iconBtn } from './scenarioBuilder/theme';

interface ScenarioBuilderProps {
  groupId: string;
  groupName?: string;
  userId: string;
  /** Open an existing scenario for editing, or as the basis of a copy. */
  initial?: { scenario: CustomScenario; mode: 'edit' | 'duplicate' };
  /** New scenarios only: land on the "describe the case" generator. */
  startWith?: 'describe';
  onSave: (scenario: CustomScenario) => void;
  onClose: () => void;
}

const STEPS: { id: StepId; label: string; hint: string; Icon: typeof FileText }[] = [
  { id: 'overview', label: 'Overview', hint: 'Name, system, difficulty', Icon: FileText },
  { id: 'patient', label: 'Patient', hint: 'Demographics & allergies', Icon: User },
  { id: 'baseline', label: 'Starting state', hint: 'Vitals at 0:00', Icon: HeartPulse },
  { id: 'timeline', label: 'Timeline', hint: 'Events & triggers', Icon: Clock },
  { id: 'objectives', label: 'Objectives', hint: 'Pass criteria & hints', Icon: Target },
  { id: 'review', label: 'Review & save', hint: 'Final check', Icon: ClipboardCheck },
];

function initialDraft(initial: ScenarioBuilderProps['initial']): ScenarioDraft {
  if (!initial) return blankDraft();
  const d = draftFromCustom(initial.scenario);
  if (initial.mode === 'edit') return d;
  return {
    ...d,
    id: crypto.randomUUID(),
    name: `${d.name} (copy)`,
    scriptedEvents: d.scriptedEvents.map((e) => ({ ...e, id: crypto.randomUUID() })),
  };
}

export default function ScenarioBuilder({ groupId, groupName, userId, initial, startWith, onSave, onClose }: ScenarioBuilderProps) {
  const isEdit = initial?.mode === 'edit';
  const [first] = useState(() => initialDraft(initial));
  const [stage, setStage] = useState<'template' | 'edit'>(initial ? 'edit' : 'template');
  const [draft, setDraftState] = useState<ScenarioDraft>(first);
  const [snapshot, setSnapshot] = useState(() => JSON.stringify(first));
  const [step, setStep] = useState<StepId>('overview');
  const [leftSteps, setLeftSteps] = useState<Set<StepId>>(() => new Set());
  const [attempted, setAttempted] = useState(false);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<null | 'close' | 'template'>(null);
  const mainRef = useRef<HTMLDivElement>(null);

  const setDraft: DraftUpdater = useCallback((fn) => setDraftState(fn), []);
  const issues = useMemo(() => validateDraft(draft), [draft]);
  const errorCount = issues.filter((i) => i.level === 'error').length;
  const dirty = useMemo(() => JSON.stringify(draft) !== snapshot, [draft, snapshot]);
  const stepIndex = STEPS.findIndex((s) => s.id === step);

  const goTo = useCallback(
    (next: StepId) => {
      setLeftSteps((prev) => (prev.has(step) ? prev : new Set(prev).add(step)));
      setStep(next);
      mainRef.current?.scrollTo({ top: 0 });
    },
    [step]
  );

  const jump = useCallback(
    (target: StepId, eventId?: string) => {
      goTo(target);
      if (eventId) setSelectedEventId(eventId);
    },
    [goTo]
  );

  const requestClose = useCallback(() => {
    if (stage === 'edit' && dirty) setConfirm('close');
    else onClose();
  }, [stage, dirty, onClose]);

  const save = useCallback(async () => {
    if (saving || stage !== 'edit') return;
    if (errorCount > 0) {
      setAttempted(true);
      goTo('review');
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      const createdBy = isEdit && initial ? initial.scenario.createdBy : userId;
      const scenario = draftToCustom(draft, createdBy, groupId);
      await saveCustomScenario(scenario);
      setSnapshot(JSON.stringify(draft));
      onSave(scenario);
    } catch (err) {
      console.error('Failed to save scenario:', err);
      setSaveError(err instanceof Error ? err.message : 'Could not save the scenario. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  }, [saving, stage, errorCount, goTo, isEdit, initial, userId, draft, groupId, onSave]);

  // Keyboard: Esc closes (or dismisses the confirm), ⌘/Ctrl+S saves.
  const keys = useRef({ requestClose, save, confirm });
  keys.current = { requestClose, save, confirm };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (keys.current.confirm) setConfirm(null);
        else keys.current.requestClose();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        keys.current.save();
      }
    };
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  const pickTemplate = (d: ScenarioDraft) => {
    setDraftState(d);
    setSnapshot(JSON.stringify(d));
    setStage('edit');
    setStep('overview');
    setLeftSteps(new Set());
    setAttempted(false);
    setSelectedEventId(null);
  };

  const stepStatus = (id: StepId): 'error' | 'warning' | 'done' | 'idle' => {
    if (id === 'review') return 'idle'; // its state is the whole draft's — shown on the page itself
    const shown = attempted || leftSteps.has(id);
    if (!shown) return 'idle';
    const own = issues.filter((i) => i.step === id);
    if (own.some((i) => i.level === 'error')) return 'error';
    return own.length ? 'warning' : 'done';
  };
  const showErrors = attempted || leftSteps.has(step);
  const stepProps = { draft, setDraft, showErrors };
  const next = STEPS[stepIndex + 1];
  const prev = STEPS[stepIndex - 1];

  return (
    <div className="fixed inset-0 z-50 flex bg-black/70 backdrop-blur-sm sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="sb-title"
        className="relative mx-auto flex w-full max-w-[1440px] flex-col overflow-hidden border-line bg-canvas shadow-2xl sm:rounded-xl sm:border"
      >
        {/* Header */}
        <header className="flex flex-shrink-0 items-center gap-3 border-b border-line px-4 py-3 sm:px-5">
          <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent">
            <Stethoscope size={16} />
          </span>
          <div className="min-w-0 flex-1">
            <div className={`${eyebrowCls} truncate`}>
              Scenario builder{groupName ? ` · ${groupName}` : ''}
            </div>
            <div id="sb-title" className="truncate font-display text-base font-bold text-ink">
              {stage === 'template' ? 'New scenario' : draft.name.trim() || 'Untitled scenario'}
            </div>
          </div>
          {stage === 'edit' && (
            <>
              <span
                className={`hidden rounded-sm px-1.5 py-0.5 tabular-nums text-[11px] sm:inline ${
                  isEdit ? 'bg-info-soft text-info' : 'bg-sunken text-ink-2'
                }`}
              >
                {isEdit ? 'EDITING' : 'DRAFT'}
              </span>
              {!initial && (
                <button type="button" className={`${btnGhost} hidden sm:inline-flex`} onClick={() => (dirty ? setConfirm('template') : setStage('template'))}>
                  <LayoutTemplate size={12} /> Templates
                </button>
              )}
            </>
          )}
          <button type="button" className={iconBtn} onClick={requestClose} aria-label="Close builder" title="Close (Esc)">
            <X size={18} />
          </button>
        </header>

        {stage === 'template' ? (
          <TemplateGallery onPick={pickTemplate} focusDescribe={startWith === 'describe'} />
        ) : (
          <>
            <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
              {/* Step rail */}
              <nav
                aria-label="Builder steps"
                className="no-scrollbar flex flex-shrink-0 gap-1 overflow-x-auto border-b border-line px-3 py-2 lg:w-60 lg:flex-col lg:overflow-visible lg:border-b-0 lg:border-r lg:px-3 lg:py-5"
              >
                {STEPS.map((s, i) => {
                  const status = stepStatus(s.id);
                  const current = s.id === step;
                  const count = issues.filter((x) => x.step === s.id && x.level === 'error').length;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      aria-current={current ? 'step' : undefined}
                      title={status === 'warning' ? 'Has suggestions' : status === 'error' ? 'Needs fixing' : undefined}
                      onClick={() => goTo(s.id)}
                      className={`or-focus group flex flex-shrink-0 items-center gap-3 rounded-md px-2.5 py-2 text-left transition-colors ${
                        current ? 'bg-sunken' : 'hover:bg-surface'
                      }`}
                    >
                      <span
                        className={`flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full border tabular-nums text-[11px] ${
                          status === 'error'
                            ? 'border-danger bg-danger-soft text-danger'
                            : status === 'warning'
                              ? 'border-warn bg-warn-soft text-warn'
                              : status === 'done'
                              ? 'border-accent bg-accent-soft text-accent'
                              : current
                                ? 'border-line-strong text-ink'
                                : 'border-line text-ink-3'
                        }`}
                      >
                        {status === 'error' ? '!' : status === 'done' || status === 'warning' ? <Check size={12} /> : i + 1}
                      </span>
                      <span className="min-w-0">
                        <span className={`block whitespace-nowrap text-sm ${current ? 'font-semibold text-ink' : 'text-ink-2 group-hover:text-ink-2'}`}>
                          {s.label}
                        </span>
                        <span className="hidden text-[11px] text-ink-3 lg:block">{s.hint}</span>
                      </span>
                      {status === 'error' && count > 0 && (
                        <span className="ml-auto hidden rounded-full bg-danger-soft px-1.5 tabular-nums text-[11px] text-danger lg:inline">{count}</span>
                      )}
                    </button>
                  );
                })}
              </nav>

              {/* Step content */}
              <main ref={mainRef} className="or-scroll min-w-0 flex-1 overflow-y-auto">
                <div className={`mx-auto px-5 py-7 sm:px-8 ${step === 'timeline' ? 'max-w-6xl' : 'max-w-3xl'}`}>
                  {step === 'overview' && <OverviewStep {...stepProps} />}
                  {step === 'patient' && <PatientStep {...stepProps} />}
                  {step === 'baseline' && <BaselineStep {...stepProps} />}
                  {step === 'timeline' && (
                    <TimelineStep {...stepProps} issues={issues} selectedId={selectedEventId} onSelect={setSelectedEventId} />
                  )}
                  {step === 'objectives' && <ObjectivesStep {...stepProps} />}
                  {step === 'review' && <ReviewStep {...stepProps} issues={issues} onJump={jump} />}
                </div>
              </main>

              {/* Live preview — the timeline needs the width more */}
              {step !== 'timeline' && (
                <aside className="or-scroll hidden w-80 flex-shrink-0 overflow-y-auto border-l border-line bg-sunken xl:block">
                  <PreviewPanel draft={draft} issues={issues} onJump={jump} />
                </aside>
              )}
            </div>

            {/* Footer */}
            <footer className="flex flex-shrink-0 flex-wrap items-center gap-3 border-t border-line bg-sunken px-4 py-3 sm:px-5">
              <button type="button" className={btnGhost} onClick={requestClose}>
                Cancel
              </button>
              <div className="hidden items-center gap-3 text-[11px] text-ink-3 md:flex">
                {dirty ? (
                  <span className="flex items-center gap-1.5 text-warn">
                    <span className="h-1.5 w-1.5 rounded-full bg-warn" /> Unsaved changes
                  </span>
                ) : (
                  <span>No unsaved changes</span>
                )}
                <span className="text-line-strong">|</span>
                <span>
                  <kbd className="tabular-nums text-ink-2">Ctrl/⌘ S</kbd> save · <kbd className="tabular-nums text-ink-2">Esc</kbd> close
                </span>
              </div>
              {saveError && <span className="text-xs text-danger" role="alert">{saveError}</span>}
              <div className="ml-auto flex items-center gap-2">
                {prev && (
                  <button type="button" className={btnSecondary} onClick={() => goTo(prev.id)}>
                    <ChevronLeft size={14} /> Back
                  </button>
                )}
                {next && (
                  <button type="button" className={btnSecondary} onClick={() => goTo(next.id)}>
                    <span className="hidden sm:inline">Next: {next.label}</span>
                    <span className="sm:hidden">Next</span>
                    <ChevronRight size={14} />
                  </button>
                )}
                <button
                  type="button"
                  className={btnPrimary}
                  onClick={save}
                  disabled={saving}
                  title={errorCount ? `${errorCount} ${errorCount === 1 ? 'issue' : 'issues'} to fix first` : undefined}
                >
                  {saving ? 'Saving…' : isEdit ? 'Save changes' : 'Save scenario'}
                </button>
              </div>
            </footer>
          </>
        )}

        {confirm && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/60 p-4">
            <div role="alertdialog" aria-modal="true" aria-labelledby="sb-confirm-title" className="w-full max-w-sm rounded-lg border border-line bg-surface p-5 shadow-2xl">
              <h3 id="sb-confirm-title" className="font-display text-lg font-bold text-ink">
                Discard unsaved changes?
              </h3>
              <p className="mt-1.5 text-sm text-ink-3">
                {confirm === 'template'
                  ? 'Choosing a new template replaces everything you have entered so far.'
                  : `Your changes to “${draft.name.trim() || 'Untitled scenario'}” have not been saved.`}
              </p>
              <div className="mt-5 flex justify-end gap-2">
                <button type="button" autoFocus className={btnSecondary} onClick={() => setConfirm(null)}>
                  Keep editing
                </button>
                <button
                  type="button"
                  className={btnDanger}
                  onClick={() => {
                    const kind = confirm;
                    setConfirm(null);
                    if (kind === 'close') onClose();
                    else setStage('template');
                  }}
                >
                  Discard
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
