import { CheckCircle, XCircle } from 'lucide-react';
import React, { useEffect, useRef } from 'react';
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
  const { patientState, actionLogs, elapsedSeconds, selectedScenario, resetSimulation, activeGroupCase, clearActiveGroupCase } = useSim();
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

  // Save case attempt for group assignments — once per completed run, even if
  // the stats re-render.
  const attemptSaved = useRef(false);
  useEffect(() => {
    if (!selectedScenario || !user || !activeGroupCase || attemptSaved.current) return;
    attemptSaved.current = true;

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
        // Recorded (or queued to retry): this run is done as a group attempt,
        // even if this screen is shown again.
        clearActiveGroupCase();
      } catch (error) {
        console.error('Failed to save case attempt:', error);
      }
    };

    saveAttempt();
  }, [selectedScenario, user, activeGroupCase, clearActiveGroupCase, stats.score, stats.success, actionLogs, elapsedSeconds]);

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
      penalties.push({ label: 'Patient mortality', points: -100 });
      score -= 100;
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

  return (
    <div className="fixed inset-0 bg-ink/60 flex items-center justify-center z-50 p-4">
      <div role="dialog" aria-modal="true" aria-label="Case debrief" className="bg-surface rounded-xl max-w-2xl w-full max-h-full flex flex-col shadow-2xl overflow-hidden">
        {/* Outcome */}
        <div className="px-6 py-5 border-b border-line flex items-center gap-4">
          {stats.success ? (
            <CheckCircle className="text-ok flex-shrink-0" size={32} aria-hidden="true" />
          ) : (
            <XCircle className="text-danger flex-shrink-0" size={32} aria-hidden="true" />
          )}
          <div className="flex-1 min-w-0">
            <h2 className="font-display text-xl font-bold text-ink">
              {patientState.status !== 'alive' ? 'The patient died' : stats.success ? 'Case completed' : 'Case goals not met'}
            </h2>
            <p className="text-sm text-ink-2 truncate">{selectedScenario?.name}</p>
          </div>
          <div className="text-right">
            <div className={`font-monitor text-4xl leading-none ${stats.score >= 80 ? 'text-ok' : stats.score >= 40 ? 'text-warn' : 'text-danger'}`}>
              {stats.score}
            </div>
            <div className="text-xs text-ink-3 mt-1">out of 100</div>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto or-scroll">
          <dl className="grid grid-cols-3 divide-x divide-line border-b border-line bg-sunken">
            <Stat label="Case time" value={`${Math.floor(elapsedSeconds / 60)}:${String(Math.floor(elapsedSeconds % 60)).padStart(2, '0')}`} />
            <Stat label="Drugs given" value={stats.medicationCount} />
            <Stat label="Actions" value={stats.actionCount} />
          </dl>

          <table className="w-full text-sm">
            <tbody className="divide-y divide-line">
              <ScoreRow label="Starting score" points={stats.scoreBreakdown.base} tone="text-ink-2" />
              {stats.scoreBreakdown.penalties.map((p) => (
                <ScoreRow key={p.label} label={p.label} points={p.points} tone="text-danger" />
              ))}
              {stats.scoreBreakdown.bonuses.map((b) => (
                <ScoreRow key={b.label} label={b.label} points={`+${b.points}`} tone="text-ok" />
              ))}
            </tbody>
          </table>
        </div>

        <div className="px-6 py-4 border-t border-line flex justify-end">
          <button
            onClick={() => {
              // Actually end the run: clear patient, scenario and timeline (pausing
              // alone left the old case selected and reopenable).
              resetSimulation();
              onContinue();
            }}
            className="or-focus w-full sm:w-auto bg-accent hover:bg-accent-dark text-white font-semibold px-5 h-11 rounded-md transition-colors"
          >
            Back to cases
          </button>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="px-6 py-3">
      <dt className="text-xs text-ink-3">{label}</dt>
      <dd className="font-monitor text-xl text-ink">{value}</dd>
    </div>
  );
}

function ScoreRow({ label, points, tone }: { label: string; points: React.ReactNode; tone: string }) {
  return (
    <tr>
      <td className="px-6 py-2 text-ink">{label}</td>
      <td className={`px-6 py-2 text-right font-semibold tabular-nums ${tone}`}>{points}</td>
    </tr>
  );
}
