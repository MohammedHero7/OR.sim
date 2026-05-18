import React from 'react';
import { CheckCircle, XCircle, BarChart3, Clock, Zap } from 'lucide-react';
import { useSim } from '../../context/SimulationContext';

interface CompletionStats {
  success: boolean;
  timeMinutes: number;
  actionCount: number;
  medicationCount: number;
  airwayCount: number;
  efficiency: number; // 0-100
  warnings: string[];
}

export default function ProcedureCompletion({ onContinue }: { onContinue: () => void }) {
  const { patientState, actionLogs, elapsedSeconds, selectedScenario } = useSim();

  const stats = calculateStats();

  function calculateStats(): CompletionStats {
    const timeMinutes = Math.round(elapsedSeconds / 60);
    const medicationCount = actionLogs.filter((l) => l.actionType === 'medication').length;
    const airwayCount = actionLogs.filter((l) => l.actionType === 'airway').length;
    const actionCount = actionLogs.length;

    const success =
      selectedScenario && patientState.status === 'alive' && selectedScenario.successCriteria(patientState, actionLogs);

    const warnings: string[] = [];

    // Calculate efficiency based on unnecessary actions and time
    let efficiency = 100;

    // Penalize excessive medications (more than 3 dose changes)
    if (medicationCount > 5) {
      efficiency -= 10;
      warnings.push('High medication frequency');
    }

    // Penalize excessive airway interventions
    if (airwayCount > 8) {
      efficiency -= 15;
      warnings.push('Multiple airway attempts');
    }

    // Penalize if patient health declined significantly
    if (patientState.spo2 < 85) {
      efficiency -= 20;
      warnings.push('SpO2 critically low');
    }
    if (patientState.bpSys < 80) {
      efficiency -= 15;
      warnings.push('Hypotensive episode');
    }

    // Penalize if took too long
    if (timeMinutes > 10) {
      efficiency -= 10;
      warnings.push('Procedure took longer than expected');
    }

    efficiency = Math.max(0, Math.min(100, efficiency));

    return {
      success,
      timeMinutes,
      actionCount,
      medicationCount,
      airwayCount,
      efficiency: Math.round(efficiency),
      warnings,
    };
  }

  const gradeScore = (score: number): { letter: string; color: string } => {
    if (score >= 90) return { letter: 'A+', color: 'text-green-600' };
    if (score >= 80) return { letter: 'A', color: 'text-green-500' };
    if (score >= 70) return { letter: 'B', color: 'text-blue-600' };
    if (score >= 60) return { letter: 'C', color: 'text-yellow-600' };
    if (score >= 50) return { letter: 'D', color: 'text-orange-600' };
    return { letter: 'F', color: 'text-red-600' };
  };

  const grade = gradeScore(stats.efficiency);

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-2xl max-w-lg w-full mx-4 shadow-2xl">
        {/* Header */}
        <div className={`px-8 py-8 border-b ${stats.success ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'}`}>
          <div className="flex items-center gap-3 mb-4">
            {stats.success ? (
              <CheckCircle className="text-green-600" size={32} />
            ) : (
              <XCircle className="text-red-600" size={32} />
            )}
            <div>
              <h2 className="text-2xl font-bold">{stats.success ? 'Procedure Complete' : 'Procedure Failed'}</h2>
              <p className="text-sm text-gray-600">{selectedScenario?.name}</p>
            </div>
          </div>
        </div>

        {/* Score Section */}
        <div className="px-8 py-8 bg-gradient-to-br from-slate-50 to-gray-50 border-b border-gray-200">
          <div className="flex items-center justify-between mb-4">
            <span className="text-gray-700 font-semibold">Work Rate</span>
            <span className={`text-5xl font-black ${grade.color}`}>{grade.letter}</span>
          </div>
          <div className="w-full bg-gray-300 rounded-full h-3 mb-2">
            <div
              className={`h-3 rounded-full transition-all ${
                stats.efficiency >= 80
                  ? 'bg-green-500'
                  : stats.efficiency >= 60
                    ? 'bg-blue-500'
                    : 'bg-orange-500'
              }`}
              style={{ width: `${stats.efficiency}%` }}
            />
          </div>
          <div className="text-right text-sm font-semibold text-gray-700">{stats.efficiency}/100</div>
        </div>

        {/* Stats Grid */}
        <div className="px-8 py-6 grid grid-cols-3 gap-4 border-b border-gray-200">
          <div className="text-center p-3 bg-slate-50 rounded-lg">
            <div className="flex justify-center mb-2">
              <Clock size={20} className="text-blue-600" />
            </div>
            <div className="text-lg font-bold text-gray-900">{stats.timeMinutes}</div>
            <div className="text-xs text-gray-600">Minutes</div>
          </div>

          <div className="text-center p-3 bg-slate-50 rounded-lg">
            <div className="flex justify-center mb-2">
              <Zap size={20} className="text-amber-600" />
            </div>
            <div className="text-lg font-bold text-gray-900">{stats.medicationCount}</div>
            <div className="text-xs text-gray-600">Medications</div>
          </div>

          <div className="text-center p-3 bg-slate-50 rounded-lg">
            <div className="flex justify-center mb-2">
              <BarChart3 size={20} className="text-purple-600" />
            </div>
            <div className="text-lg font-bold text-gray-900">{stats.actionCount}</div>
            <div className="text-xs text-gray-600">Actions</div>
          </div>
        </div>

        {/* Warnings */}
        {stats.warnings.length > 0 && (
          <div className="px-8 py-4 border-b border-gray-200 bg-amber-50">
            <div className="text-sm font-semibold text-amber-900 mb-2">Observations:</div>
            <ul className="space-y-1">
              {stats.warnings.map((w, i) => (
                <li key={i} className="text-xs text-amber-800">
                  • {w}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Actions */}
        <div className="px-8 py-6 flex gap-3">
          <button
            onClick={onContinue}
            className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 rounded-lg transition-colors"
          >
            Continue to Scenarios
          </button>
        </div>
      </div>
    </div>
  );
}
