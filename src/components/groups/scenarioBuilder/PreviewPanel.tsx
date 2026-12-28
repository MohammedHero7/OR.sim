import { AlertCircle, AlertTriangle, CheckCircle2, Lightbulb } from 'lucide-react';
import { BASELINE, Issue, ScenarioDraft, StepId, rhythmLabel } from '../../../data/scenarioAuthoring';
import { CATEGORY_LABELS, CHANNELS, DIFFICULTY } from '../../../data/scenarioMeta';
import { DifficultyMeter, Trace } from './fields';
import { eyebrowCls } from './theme';

/** Right-hand rail: the case card exactly as trainees will see it, the
 *  monitor at 0:00, and what's left to do. */
export default function PreviewPanel({ draft, issues, onJump }: {
  draft: ScenarioDraft;
  issues: Issue[];
  onJump: (step: StepId, eventId?: string) => void;
}) {
  const ch = CHANNELS[draft.category];
  const diff = DIFFICULTY[draft.difficulty];
  const p = draft.patientInfo;
  const s = { ...BASELINE, ...draft.initialState };
  const changed = (k: keyof typeof s) => k in draft.initialState;
  const errors = issues.filter((i) => i.level === 'error');
  const warnings = issues.filter((i) => i.level === 'warning');
  const hintCount = draft.hints.filter((h) => h.trim()).length;

  return (
    <div className="space-y-6 p-5">
      <div>
        <div className={`${eyebrowCls} mb-2`}>Case card preview</div>
        <div className="overflow-hidden rounded-lg border border-line bg-surface">
          <div className="relative h-9 border-b border-line" style={{ backgroundColor: `${ch.dim}0.05)` }}>
            <Trace path={ch.path} color={ch.color} dim={ch.dim} className="absolute inset-0 h-full w-full" />
            <span className="absolute right-1.5 top-1 rounded bg-surface/90 px-1.5 text-[11px] leading-5" style={{ color: `${ch.dim}0.8)` }}>
              {ch.label}
            </span>
          </div>
          <div className="p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-[11px] uppercase tracking-wide" style={{ color: ch.color }}>
                  {CATEGORY_LABELS[draft.category]}
                </span>
                <span className="rounded-sm bg-sunken px-1.5 py-0.5 tabular-nums text-[11px] text-ink-2">CUSTOM</span>
              </div>
              <DifficultyMeter bars={diff.bars} color={diff.color} label={diff.label} />
            </div>
            <h3 className="font-display text-[15px] font-bold leading-snug text-ink">
              {draft.name.trim() || <span className="text-ink-3">Untitled scenario</span>}
            </h3>
            <p className="mt-1.5 line-clamp-4 text-[13px] leading-relaxed text-ink-3">
              {draft.description.trim() || <span className="text-ink-3">Your summary will appear here.</span>}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3 tabular-nums text-[11px] text-ink-3">
              <span className="text-ink-2">{p.name.trim() || 'Patient'}</span>
              <span className="text-line-strong">/</span>
              <span>{p.age}y</span>
              <span className="text-line-strong">/</span>
              <span>{p.weight}kg</span>
              <span className="text-line-strong">/</span>
              <span>ASA {['I', 'II', 'III', 'IV', 'V'][p.asa - 1]}</span>
            </div>
            {hintCount > 0 && (
              <div className="mt-2.5 flex items-center gap-1.5 text-[11px] text-ink-3">
                <Lightbulb size={11} /> {hintCount} hint{hintCount > 1 ? 's' : ''}
              </div>
            )}
          </div>
        </div>
      </div>

      <div>
        <div className={`${eyebrowCls} mb-2`}>Monitor at 0:00</div>
        <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-screen-line bg-screen p-2">
          <Readout label="HR" value={String(Math.round(s.hr))} unit="bpm" color="#3DF07B" changed={changed('hr')} />
          <Readout label="ABP" value={`${Math.round(s.bpSys)}/${Math.round(s.bpDia)}`} unit="mmHg" color="#FF6B6B" changed={changed('bpSys') || changed('bpDia')} />
          <Readout label="SpO₂" value={String(Math.round(s.spo2))} unit="%" color="#35D5F5" changed={changed('spo2')} />
          <Readout label="EtCO₂" value={String(Math.round(s.etco2))} unit="mmHg" color="#FFE14D" changed={changed('etco2')} />
          <Readout label="RR" value={String(Math.round(s.rr))} unit="/min" color="#D5E0E4" changed={changed('rr')} />
          <Readout label="Temp" value={s.temp.toFixed(1)} unit="°C" color="#D5E0E4" changed={changed('temp')} />
          <div className="col-span-2 flex items-center justify-between px-1.5 pt-1 tabular-nums text-[11px] text-screen-dim">
            <span className={changed('rhythm') ? 'text-capno' : ''}>{rhythmLabel(s.rhythm)}</span>
            <span>
              {s.isIntubated ? 'ETT' : s.isMasked ? 'MASK' : 'NO AIRWAY'} · FiO₂ {Math.round(s.fio2 * 100)}%
            </span>
          </div>
        </div>
      </div>

      <div>
        <div className={`${eyebrowCls} mb-2`}>Readiness</div>
        {issues.length === 0 ? (
          <p className="flex items-center gap-2 text-xs text-accent-dark">
            <CheckCircle2 size={14} className="text-accent" /> Everything looks good.
          </p>
        ) : (
          <ul className="space-y-1">
            {[...errors, ...warnings].slice(0, 6).map((i, n) => (
              <li key={n}>
                <button
                  type="button"
                  onClick={() => onJump(i.step, i.eventId)}
                  className="or-focus flex w-full items-start gap-2 rounded px-1 py-1 text-left text-[11px] leading-snug hover:bg-sunken"
                >
                  {i.level === 'error' ? (
                    <AlertCircle size={12} className="mt-px flex-shrink-0 text-danger" />
                  ) : (
                    <AlertTriangle size={12} className="mt-px flex-shrink-0 text-warn" />
                  )}
                  <span className={i.level === 'error' ? 'text-danger' : 'text-warn'}>{i.message}</span>
                </button>
              </li>
            ))}
            {issues.length > 6 && <li className="px-1 text-[11px] text-ink-3">+{issues.length - 6} more on the Review step</li>}
          </ul>
        )}
      </div>
    </div>
  );
}

function Readout({ label, value, unit, color, changed }: { label: string; value: string; unit: string; color: string; changed: boolean }) {
  return (
    <div className="rounded border border-screen-line px-2 py-1.5">
      <div className="flex items-center justify-between text-[11px] tracking-wide" style={{ color }}>
        <span>{label}</span>
        {changed && <span className="h-1.5 w-1.5 rounded-full bg-capno" title="Changed from normal" />}
      </div>
      <div className="tabular-nums text-lg font-semibold leading-tight" style={{ color }}>
        {value}
        <span className="ml-1 text-[11px] font-normal text-screen-dim">{unit}</span>
      </div>
    </div>
  );
}
