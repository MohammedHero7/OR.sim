import React, { useRef, useEffect } from 'react';
import { Play, Pause, RotateCcw, Clock, Pill, Wind, Activity, Monitor, Zap } from 'lucide-react';
import { useSim } from '../../context/SimulationContext';
import { ActionLog } from '../../types';

function formatElapsed(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

function ActionIcon({ type }: { type: ActionLog['actionType'] }) {
  const cls = 'w-3 h-3 flex-shrink-0';
  switch (type) {
    case 'medication': return <Pill className={`${cls} text-blue-500`} />;
    case 'airway': return <Wind className={`${cls} text-green-500`} />;
    case 'monitoring': return <Monitor className={`${cls} text-gray-400`} />;
    case 'vitals': return <Activity className={`${cls} text-cyan-500`} />;
    case 'system': return <Zap className={`${cls} text-yellow-500`} />;
    default: return <Clock className={`${cls} text-gray-400`} />;
  }
}

function typeColor(type: ActionLog['actionType']): string {
  switch (type) {
    case 'medication': return 'border-blue-200 bg-blue-50';
    case 'airway': return 'border-green-200 bg-green-50';
    case 'vitals': return 'border-cyan-200 bg-cyan-50';
    case 'system': return 'border-yellow-200 bg-yellow-50';
    default: return 'border-gray-200 bg-white';
  }
}

export default function ActionTimeline() {
  const { actionLogs, isRunning, elapsedSeconds, startSimulation: _s, stopSimulation, resetSimulation, selectedScenario } = useSim();
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = 0;
    }
  }, [actionLogs.length]);

  return (
    <div className="h-full flex flex-col bg-white border-r border-gray-200">
      {/* Header */}
      <div className="px-4 py-3 border-b border-gray-200 bg-gray-50">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wider flex items-center gap-1.5">
            <Clock size={14} />
            Timeline
          </h2>
          <div className={`font-mono text-xl font-bold tabular-nums ${isRunning ? 'text-gray-800' : 'text-gray-400'}`}>
            {formatElapsed(elapsedSeconds)}
          </div>
        </div>

        {/* Controls */}
        <div className="flex gap-2">
          <button
            onClick={isRunning ? stopSimulation : () => {}}
            disabled={!isRunning}
            className="flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded border transition-colors
              disabled:opacity-40 disabled:cursor-not-allowed
              border-gray-300 text-gray-700 hover:bg-gray-100"
          >
            <Pause size={12} />
            Pause
          </button>
          <button
            onClick={resetSimulation}
            className="flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border border-gray-300 text-gray-700 hover:bg-gray-100 transition-colors"
          >
            <RotateCcw size={12} />
            Reset
          </button>
        </div>

        {/* Scenario info */}
        {selectedScenario && (
          <div className="mt-2 px-2 py-1.5 bg-blue-50 border border-blue-200 rounded text-xs">
            <div className="font-semibold text-blue-800">{selectedScenario.name}</div>
            <div className="text-blue-600 mt-0.5">{selectedScenario.description}</div>
          </div>
        )}
      </div>

      {/* Hints */}
      {selectedScenario && selectedScenario.hints.length > 0 && (
        <div className="px-3 py-2 border-b border-gray-100 bg-amber-50">
          <p className="text-xs font-semibold text-amber-700 mb-1">Clinical Guidance</p>
          {selectedScenario.hints.map((h, i) => (
            <p key={i} className="text-xs text-amber-600 flex gap-1 mb-0.5">
              <span className="font-bold text-amber-500">›</span>
              {h}
            </p>
          ))}
        </div>
      )}

      {/* Log */}
      <div ref={logRef} className="flex-1 overflow-y-auto px-3 py-2 space-y-1.5">
        {actionLogs.length === 0 ? (
          <div className="text-center text-gray-400 text-xs mt-8">
            <Clock size={24} className="mx-auto mb-2 opacity-30" />
            No actions recorded yet
          </div>
        ) : (
          actionLogs.map((log) => (
            <div
              key={log.id}
              className={`flex gap-2 items-start p-2 rounded border text-xs ${typeColor(log.actionType)}`}
            >
              <ActionIcon type={log.actionType} />
              <div className="flex-1 min-w-0">
                <span className="text-gray-800 leading-tight">{log.description}</span>
              </div>
              <span className="font-mono text-gray-400 text-xs flex-shrink-0 tabular-nums">
                {formatElapsed(log.elapsedSeconds)}
              </span>
            </div>
          ))
        )}
      </div>

      {/* Log count */}
      <div className="px-3 py-2 border-t border-gray-200 bg-gray-50 text-xs text-gray-400 flex justify-between">
        <span>{actionLogs.length} events</span>
        {actionLogs.length > 0 && (
          <button
            onClick={() => navigator.clipboard?.writeText(
              actionLogs.map(l => `[${formatElapsed(l.elapsedSeconds)}] ${l.description}`).reverse().join('\n')
            )}
            className="text-blue-500 hover:text-blue-700 transition-colors"
          >
            Copy for handoff
          </button>
        )}
      </div>
    </div>
  );
}
