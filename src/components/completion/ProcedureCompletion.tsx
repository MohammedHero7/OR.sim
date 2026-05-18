import { CheckCircle, XCircle, BarChart3, Clock, Zap } from 'lucide-react';
import { useEffect } from 'react';
import { useSim } from '../../context/SimulationContext';
import { useAuth } from '../../auth/AuthContext';
import { ScenarioScore } from '../../types';
import { db } from '../../lib/firebase';
import { doc, setDoc, getDoc } from 'firebase/firestore';
import { saveCaseAttempt } from '../../lib/caseAttempts';

interface CompletionStats {
  success: boolean;
  timeMinutes: number;
  actionCount: number;
  medicationCount: number;
  airwayCount: number;
  efficiency: number; // 0-100
  score: number; // 0-100, starts at 50
  warnings: string[];
  scoreBreakdown: {
    base: number;
    bonuses: { label: string; points: number }[];
    penalties: { label: string; points: number }[];
  };
}

export default function ProcedureCompletion({ onContinue }: { onContinue: () => void }) {
  const { patientState, actionLogs, elapsedSeconds, selectedScenario, stopSimulation, activeGroupCase } = useSim();
  const { user } = useAuth();

  const stats = calculateStats();

  // Save score to Firebase
  useEffect(() => {
    if (selectedScenario && user) {
      const saveScore = async () => {
        try {
          const userScoresRef = doc(db, 'users', user.id, 'scenarioScores', selectedScenario.id);
          const existingDoc = await getDoc(userScoresRef);
          const existingScore = existingDoc.exists() ? existingDoc.data() : null;

          const newScore: ScenarioScore = {
            scenarioId: selectedScenario.id,
            scenarioName: selectedScenario.name,
            highestScore: Math.max(stats.score, existingScore?.highestScore || 0),
            completedAt: new Date(),
            success: stats.success,
          };

          await setDoc(userScoresRef, {
            ...newScore,
            completedAt: newScore.completedAt.toISOString(),
          });
        } catch (error) {
          console.error('Failed to save score:', error);
        }
      };

      saveScore();
    }
  }, [selectedScenario, user, stats.score, stats.success]);

  // Save case attempt for group assignments
  useEffect(() => {
    if (!selectedScenario || !user || !activeGroupCase) return;

    const saveAttempt = async () => {
      try {
        await saveCaseAttempt({
          id: crypto.randomUUID(),
          caseId: activeGroupCase.caseId,
          groupId: activeGroupCase.groupId,
          userId: user.id,
          displayName: user.displayName,
          scenarioId: selectedScenario.id,
          score: stats.score,
          success: stats.success,
          actionLogs: actionLogs.map((l) => ({
            id: l.id,
            elapsedSeconds: l.elapsedSeconds,
            actionType: l.actionType,
            description: l.description,
            details: l.details,
            timestamp: l.timestamp.toISOString(),
          })),
          elapsedSeconds,
          completedAt: new Date().toISOString(),
        });
      } catch (error) {
        console.error('Failed to save case attempt:', error);
      }
    };

    saveAttempt();
  }, [selectedScenario, user, activeGroupCase, stats.score, stats.success, actionLogs, elapsedSeconds]);

  function calculateStats(): CompletionStats {
    const timeMinutes = Math.round(elapsedSeconds / 60);
    const medicationCount = actionLogs.filter((l) => l.actionType === 'medication').length;
    const airwayCount = actionLogs.filter((l) => l.actionType === 'airway').length;
    const actionCount = actionLogs.length;

    const success: boolean = !!(
      selectedScenario && patientState.status === 'alive' && selectedScenario.successCriteria(patientState, actionLogs)
    );

    const warnings: string[] = [];
    const bonuses: { label: string; points: number }[] = [];
    const penalties: { label: string; points: number }[] = [];

    // Start with base score of 50
    let score = 50;

    // BONUSES (for good performance)
    if (success) {
      bonuses.push({ label: 'Scenario completed successfully', points: 15 });
      score += 15;
    }

    if (patientState.status === 'alive') {
      bonuses.push({ label: 'Patient survived', points: 10 });
      score += 10;
    }

    if (timeMinutes <= 5) {
      bonuses.push({ label: 'Fast completion (≤5 min)', points: 8 });
      score += 8;
    } else if (timeMinutes <= 8) {
      bonuses.push({ label: 'Good pace (≤8 min)', points: 5 });
      score += 5;
    }

    if (medicationCount <= 3) {
      bonuses.push({ label: 'Efficient medication use', points: 7 });
      score += 7;
    }

    if (patientState.spo2 >= 95) {
      bonuses.push({ label: 'Excellent oxygenation', points: 6 });
      score += 6;
    }

    if (patientState.bpSys >= 100 && patientState.bpSys <= 140) {
      bonuses.push({ label: 'Good blood pressure control', points: 5 });
      score += 5;
    }

    // PENALTIES (for mistakes)
    if (patientState.spo2 < 85) {
      penalties.push({ label: 'SpO2 critically low (<85%)', points: -12 });
      score -= 12;
      warnings.push('SpO2 critically low');
    } else if (patientState.spo2 < 90) {
      penalties.push({ label: 'SpO2 below target (<90%)', points: -8 });
      score -= 8;
      warnings.push('SpO2 below target');
    }

    if (patientState.bpSys < 80) {
      penalties.push({ label: 'Hypotensive episode (<80 mmHg)', points: -10 });
      score -= 10;
      warnings.push('Hypotensive episode');
    } else if (patientState.bpSys < 95) {
      penalties.push({ label: 'Low blood pressure (<95 mmHg)', points: -6 });
      score -= 6;
      warnings.push('Low blood pressure');
    }

    if (patientState.bpSys > 160) {
      penalties.push({ label: 'Hypertensive episode (>160 mmHg)', points: -8 });
      score -= 8;
      warnings.push('Hypertensive episode');
    }

    if (medicationCount > 5) {
      penalties.push({ label: 'High medication frequency', points: -8 });
      score -= 8;
      warnings.push('High medication frequency');
    }

    if (airwayCount > 8) {
      penalties.push({ label: 'Multiple airway attempts', points: -10 });
      score -= 10;
      warnings.push('Multiple airway attempts');
    }

    if (timeMinutes > 12) {
      penalties.push({ label: 'Procedure took too long (>12 min)', points: -9 });
      score -= 9;
      warnings.push('Procedure took longer than expected');
    }

    if (patientState.status !== 'alive') {
      penalties.push({ label: 'Patient mortality', points: -25 });
      score -= 25;
      warnings.push('Patient did not survive');
    }

    // Calculate efficiency for backwards compatibility
    let efficiency = 100;
    if (medicationCount > 5) efficiency -= 10;
    if (airwayCount > 8) efficiency -= 15;
    if (patientState.spo2 < 85) efficiency -= 20;
    if (patientState.bpSys < 80) efficiency -= 15;
    if (timeMinutes > 10) efficiency -= 10;
    efficiency = Math.max(0, Math.min(100, efficiency));

    // Clamp score to 0-100
    score = Math.max(0, Math.min(100, score));

    return {
      success,
      timeMinutes,
      actionCount,
      medicationCount,
      airwayCount,
      efficiency: Math.round(efficiency),
      score: Math.round(score),
      warnings,
      scoreBreakdown: { base: 50, bonuses, penalties },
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
          <div className="flex items-center justify-between mb-6">
            <span className="text-gray-700 font-semibold">Performance Score</span>
            <span
              className={`text-5xl font-black ${
                stats.score >= 80
                  ? 'text-green-600'
                  : stats.score >= 60
                    ? 'text-blue-600'
                    : stats.score >= 40
                      ? 'text-yellow-600'
                      : 'text-red-600'
              }`}
            >
              {stats.score}
            </span>
          </div>
          <div className="w-full bg-gray-300 rounded-full h-3 mb-2">
            <div
              className={`h-3 rounded-full transition-all ${
                stats.score >= 80
                  ? 'bg-green-500'
                  : stats.score >= 60
                    ? 'bg-blue-500'
                    : stats.score >= 40
                      ? 'bg-yellow-500'
                      : 'bg-red-500'
              }`}
              style={{ width: `${Math.min(100, stats.score)}%` }}
            />
          </div>
          <div className="text-right text-sm font-semibold text-gray-700">{stats.score}/100</div>

          {/* Score Breakdown */}
          <div className="mt-4 pt-4 border-t border-gray-300 text-xs">
            <div className="mb-2 font-semibold text-gray-700">Base Score: {stats.scoreBreakdown.base}</div>

            {stats.scoreBreakdown.bonuses.length > 0 && (
              <div className="mb-3">
                <div className="font-semibold text-green-700 mb-1">✓ Bonuses:</div>
                <div className="space-y-1 ml-2">
                  {stats.scoreBreakdown.bonuses.map((b, i) => (
                    <div key={i} className="flex justify-between text-green-700">
                      <span>{b.label}</span>
                      <span className="font-semibold">+{b.points}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {stats.scoreBreakdown.penalties.length > 0 && (
              <div>
                <div className="font-semibold text-red-700 mb-1">✗ Penalties:</div>
                <div className="space-y-1 ml-2">
                  {stats.scoreBreakdown.penalties.map((p, i) => (
                    <div key={i} className="flex justify-between text-red-700">
                      <span>{p.label}</span>
                      <span className="font-semibold">{p.points}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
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
            onClick={() => {
              stopSimulation();
              onContinue();
            }}
            className="flex-1 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-semibold py-3 rounded-lg transition-colors cursor-pointer z-50"
          >
            Continue to Scenarios
          </button>
        </div>
      </div>
    </div>
  );
}
