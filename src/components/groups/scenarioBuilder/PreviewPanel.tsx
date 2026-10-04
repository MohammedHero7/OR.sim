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
        <div className="overflow-hidden rounded-lg border border-[rgba(148,196,189,0.14)] bg-[#0F1A1A]">
          <div className="relative h-9 border-b border-[rgba(148,196,189,0.1)]" style={{ backgroundColor: `${ch.dim}0.05)` }}>
            <Trace path={ch.path} color={ch.color} dim={ch.dim} className="absolute inset-0 h-full w-full" />
            <span className="absolute right-2.5 top-1.5 font-mono text-[9px] tracking-[0.15em]" style={{ color: `${ch.dim}0.8)` }}>
              {ch.label}
            </span>
          </div>
          <div className="p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] uppercase tracking-[0.2em]" style={{ color: ch.color }}>
                  {CATEGORY_LABELS[draft.category]}
                </span>
                <span className="rounded-sm bg-[rgba(148,196,189,0.1)] px-1.5 py-0.5 font-mono text-[9px] tracking-wider text-[#9DB8B4]">CUSTOM</span>
              </div>
              <DifficultyMeter bars={diff.bars} color={diff.color} label={diff.label} />
            </div>
            <h3 className="font-display text-[15px] font-bold leading-snug text-[#E8F2F0]">
              {draft.name.trim() || <span className="text-[#4F6866]">Untitled scenario</span>}
            </h3>
            <p className="mt-1.5 line-clamp-4 text-[13px] leading-relaxed text-[#7E9A96]">
              {draft.description.trim() || <span className="text-[#4F6866]">Your summary will appear here.</span>}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[rgba(148,196,189,0.08)] pt-3 font-mono text-[11px] text-[#6B8783]">
              <span className="text-[#9DB8B4]">{p.name.trim() || 'Patient'}</span>
              <span className="text-[rgba(148,196,189,0.25)]">/</span>
              <span>{p.age}y</span>
              <span className="text-[rgba(148,196,189,0.25)]">/</span>
              <span>{p.weight}kg</span>
              <span className="text-[rgba(148,196,189,0.25)]">/</span>
              <span>ASA {['I', 'II', 'III', 'IV', 'V'][p.asa - 1]}</span>
            </div>
            {hintCount > 0 && (
              <div className="mt-2.5 flex items-center gap-1.5 text-[11px] text-[#6B8783]">
                <Lightbulb size={11} /> {hintCount} hint{hintCount > 1 ? 's' : ''}
              </div>
            )}
          </div>
        </div>
      </div>

      <div>
        <div className={`${eyebrowCls} mb-2`}>Monitor at 0:00</div>
        <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-[rgba(148,196,189,0.14)] bg-[#060C0C] p-2">
          <Readout label="HR" value={String(Math.round(s.hr))} unit="bpm" color="#2FE08A" changed={changed('hr')} />
          <Readout label="ABP" value={`${Math.round(s.bpSys)}/${Math.round(s.bpDia)}`} unit="mmHg" color="#FF5A66" changed={changed('bpSys') || changed('bpDia')} />
          <Readout label="SpO₂" value={String(Math.round(s.spo2))} unit="%" color="#33C5E8" changed={changed('spo2')} />
          <Readout label="EtCO₂" value={String(Math.round(s.etco2))} unit="mmHg" color="#F5B83D" changed={changed('etco2')} />
          <Readout label="RR" value={String(Math.round(s.rr))} unit="/min" color="#E8F2F0" changed={changed('rr')} />
          <Readout label="Temp" value={s.temp.toFixed(1)} unit="°C" color="#E8F2F0" changed={changed('temp')} />
          <div className="col-span-2 flex items-center justify-between px-1.5 pt-1 font-mono text-[10px] text-[#6B8783]">
            <span className={changed('rhythm') ? 'text-[#F5B83D]' : ''}>{rhythmLabel(s.rhythm)}</span>
            <span>
              {s.isIntubated ? 'ETT' : s.isMasked ? 'MASK' : 'NO AIRWAY'} · FiO₂ {Math.round(s.fio2 * 100)}%
            </span>
          </div>
        </div>
      </div>

      <div>
        <div className={`${eyebrowCls} mb-2`}>Readiness</div>
        {issues.length === 0 ? (
          <p className="flex items-center gap-2 text-xs text-[#9FF0C8]">
            <CheckCircle2 size={14} className="text-[#2FE08A]" /> Everything looks good.
          </p>
        ) : (
          <ul className="space-y-1">
            {[...errors, ...warnings].slice(0, 6).map((i, n) => (
              <li key={n}>
                <button
                  type="button"
                  onClick={() => onJump(i.step, i.eventId)}
                  className="or-focus flex w-full items-start gap-2 rounded px-1 py-1 text-left text-[11px] leading-snug hover:bg-white/5"
                >
                  {i.level === 'error' ? (
                    <AlertCircle size={12} className="mt-px flex-shrink-0 text-[#FF5A66]" />
                  ) : (
                    <AlertTriangle size={12} className="mt-px flex-shrink-0 text-[#F5B83D]" />
                  )}
                  <span className={i.level === 'error' ? 'text-[#FFB3B9]' : 'text-[#B9A878]'}>{i.message}</span>
                </button>
              </li>
            ))}
            {issues.length > 6 && <li className="px-1 text-[11px] text-[#5E7A77]">+{issues.length - 6} more on the Review step</li>}
          </ul>
        )}
      </div>
    </div>
  );
}

function Readout({ label, value, unit, color, changed }: { label: string; value: string; unit: string; color: string; changed: boolean }) {
  return (
    <div className="rounded border border-[rgba(148,196,189,0.08)] px-2 py-1.5">
      <div className="flex items-center justify-between font-mono text-[9px] tracking-[0.12em]" style={{ color }}>
        <span>{label}</span>
        {changed && <span className="h-1.5 w-1.5 rounded-full bg-[#F5B83D]" title="Changed from normal" />}
      </div>
      <div className="font-mono text-lg font-semibold leading-tight tabular-nums" style={{ color }}>
        {value}
        <span className="ml-1 text-[9px] font-normal text-[#5E7A77]">{unit}</span>
      </div>
    </div>
  );
}
