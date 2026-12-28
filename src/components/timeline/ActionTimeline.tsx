import { useRef, useEffect } from 'react';
import { Pause, RotateCcw, ChevronRight, Clock, Pill, Wind, Activity, Monitor, Zap } from 'lucide-react';
import { useSim } from '../../context/SimulationContext';
import { ActionLog } from '../../types';

function formatElapsed(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

const TYPE: Record<string, { icon: typeof Clock; cls: string }> = {
  medication: { icon: Pill, cls: 'text-info' },
  airway: { icon: Wind, cls: 'text-accent' },
  vitals: { icon: Activity, cls: 'text-ok' },
  monitoring: { icon: Monitor, cls: 'text-ink-3' },
  system: { icon: Zap, cls: 'text-ink-3' },
};

function ActionIcon({ type }: { type: ActionLog['actionType'] }) {
  const { icon: Icon, cls } = TYPE[type] ?? { icon: Clock, cls: 'text-ink-3' };
  return <Icon size={14} className={`mt-0.5 flex-shrink-0 ${cls}`} aria-hidden="true" />;
}

export default function ActionTimeline() {
  const { actionLogs, isRunning, elapsedSeconds, stopSimulation, resetSimulation, selectedScenario } = useSim();
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = 0;
    }
  }, [actionLogs.length]);

  const btn =
    'or-focus h-9 flex items-center justify-center gap-1.5 px-3 text-[13px] font-medium rounded-md border border-line-strong ' +
    'text-ink-2 hover:bg-sunken hover:text-ink transition-colors disabled:opacity-40 disabled:cursor-not-allowed';

  return (
    <section aria-label="Case record" className="h-full flex flex-col bg-surface">
      <div className="px-4 py-2.5 border-b border-line flex items-center gap-2">
        <div className="mr-auto">
          <div className="text-xs text-ink-3">{isRunning ? 'Case time' : 'Paused at'}</div>
          <div className="font-monitor text-xl leading-6 text-ink">{formatElapsed(elapsedSeconds)}</div>
        </div>
        <button onClick={isRunning ? stopSimulation : () => {}} disabled={!isRunning} className={btn}>
          <Pause size={13} />
          Pause
        </button>
        <button onClick={resetSimulation} className={btn}>
          <RotateCcw size={13} />
          Reset
        </button>
      </div>

      <div className="flex-1 min-h-0 flex flex-col overflow-y-auto or-scroll" ref={logRef}>
        {selectedScenario && (
          <div className="px-4 py-3 border-b border-line text-[13px] leading-snug">
            <div className="font-semibold text-ink">{selectedScenario.name}</div>
            <p className="text-ink-2 mt-0.5">{selectedScenario.description}</p>
            {selectedScenario.hints.length > 0 && (
              <details className="group mt-2" open>
                <summary className="or-focus flex cursor-pointer list-none items-center gap-1 font-semibold text-accent">
                  <ChevronRight size={13} className="transition-transform group-open:rotate-90" aria-hidden="true" />
                  Guidance
                </summary>
                <ul className="mt-1 space-y-1 pl-[17px] text-ink-2">
                  {selectedScenario.hints.map((h, i) => (
                    <li key={i}>{h}</li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        )}

        {actionLogs.length === 0 ? (
          <p className="px-4 py-6 text-center text-[13px] text-ink-3">Drugs and actions you give are recorded here.</p>
        ) : (
          <ol className="divide-y divide-line">
            {actionLogs.map((log) => (
              <li key={log.id} className="flex gap-2.5 items-start px-4 py-2 text-[13px] leading-snug">
                <span className="w-10 flex-shrink-0 text-ink-3 tabular-nums">{formatElapsed(log.elapsedSeconds)}</span>
                <ActionIcon type={log.actionType} />
                <span className="flex-1 min-w-0 text-ink break-words">{log.description}</span>
              </li>
            ))}
          </ol>
        )}
      </div>

      <div className="px-4 py-2 border-t border-line text-xs text-ink-3 flex justify-between">
        <span>{actionLogs.length} {actionLogs.length === 1 ? 'entry' : 'entries'}</span>
        {actionLogs.length > 0 && (
          <button
            onClick={() => navigator.clipboard?.writeText(
              actionLogs.map(l => `[${formatElapsed(l.elapsedSeconds)}] ${l.description}`).reverse().join('\n')
            )}
            className="or-focus font-medium text-accent hover:text-accent-dark transition-colors"
          >
            Copy for handoff
          </button>
        )}
      </div>
    </section>
  );
}
