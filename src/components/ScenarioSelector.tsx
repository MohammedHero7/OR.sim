import { useState, useMemo, useEffect } from 'react';
import { Activity, ChevronRight, Star, AlertTriangle, BookOpen, CheckCircle } from 'lucide-react';
import { useSim } from '../context/SimulationContext';
import { useAuth } from '../auth/AuthContext';
import { SCENARIOS } from '../data/scenarios';
import { Scenario, ScenarioCategory, ScenarioScore, CustomScenario } from '../types';
import { db } from '../lib/firebase';
import { collection, getDocs } from 'firebase/firestore';
import { listPersonalScenarios, customScenarioToRuntime } from '../lib/customScenarios';

const CATEGORY_LABELS: Record<ScenarioCategory, string> = {
  airway: 'Airway / Respiratory',
  cardiovascular: 'Cardiovascular',
  metabolic: 'Metabolic / Neuro',
  neuro: 'Neurological',
  routine: 'Routine Procedures',
};

const DIFFICULTY_COLORS: Record<Scenario['difficulty'], string> = {
  beginner: 'bg-green-100 text-green-700',
  intermediate: 'bg-yellow-100 text-yellow-700',
  advanced: 'bg-red-100 text-red-700',
};

const CATEGORY_ICONS: Record<ScenarioCategory, string> = {
  airway: '🫁',
  cardiovascular: '❤️',
  metabolic: '⚗️',
  neuro: '🧠',
  routine: '✅',
};

const CATEGORY_ORDER: ScenarioCategory[] = ['routine', 'airway', 'cardiovascular', 'metabolic', 'neuro'];

export default function ScenarioSelector() {
  const { startSimulation, isRunning, selectedScenario } = useSim();
  const { user } = useAuth();
  const [selectedCategory, setSelectedCategory] = useState<ScenarioCategory | 'all'>('all');
  const [scores, setScores] = useState<ScenarioScore[]>([]);
  const [customScenarios, setCustomScenarios] = useState<CustomScenario[]>([]);
  const [loading, setLoading] = useState(true);

  // Fetch scores and custom scenarios from Firebase
  useEffect(() => {
    const fetchScores = async () => {
      if (!user) {
        setLoading(false);
        return;
      }

      try {
        const scoresCollectionRef = collection(db, 'users', user.id, 'scenarioScores');
        const snapshot = await getDocs(scoresCollectionRef);
        const fetchedScores: ScenarioScore[] = snapshot.docs.map((doc) => ({
          ...doc.data(),
          completedAt: new Date(doc.data().completedAt),
        } as ScenarioScore));
        setScores(fetchedScores);
        console.log('Loaded scenario scores:', fetchedScores);

        // Fetch custom scenarios
        const scenarios = await listPersonalScenarios(user.id);
        setCustomScenarios(scenarios);
        console.log('Loaded custom scenarios:', scenarios);
      } catch (error) {
        console.error('Failed to fetch scores/scenarios:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchScores();
  }, [user]);

  // Poll for new scores every 3 seconds when component is visible
  useEffect(() => {
    if (!user) return;

    const interval = setInterval(async () => {
      try {
        const scoresCollectionRef = collection(db, 'users', user.id, 'scenarioScores');
        const snapshot = await getDocs(scoresCollectionRef);
        const fetchedScores: ScenarioScore[] = snapshot.docs.map((doc) => ({
          ...doc.data(),
          completedAt: new Date(doc.data().completedAt),
        } as ScenarioScore));
        setScores(fetchedScores);
      } catch (error) {
        console.error('Failed to refresh scores:', error);
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [user]);

  const scoreMap = useMemo(
    () => new Map(scores.map((s) => [s.scenarioId, s])),
    [scores]
  );

  const filtered = selectedCategory === 'all'
    ? SCENARIOS
    : SCENARIOS.filter((s) => s.category === selectedCategory);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex flex-col">
      {/* Header */}
      <div className="border-b border-white/10 bg-black/30 backdrop-blur-sm px-8 py-6">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 rounded-xl bg-green-500/20 border border-green-500/30 flex items-center justify-center">
              <Activity size={22} className="text-green-400" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-white tracking-tight">MedSick</h1>
              <p className="text-sm text-slate-400">Anesthesia OR Simulator — High-Fidelity Clinical Training</p>
            </div>
          </div>
          <div className="flex items-center gap-3 text-sm text-slate-400">
            <BookOpen size={16} />
            <span>{SCENARIOS.length} scenarios available</span>
          </div>
        </div>
      </div>

      <div className="flex-1 max-w-6xl mx-auto w-full px-8 py-8">
        {/* Active scenario notice */}
        {isRunning && selectedScenario && (
          <div className="mb-6 flex items-center gap-3 bg-green-900/40 border border-green-500/30 rounded-xl px-4 py-3">
            <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
            <span className="text-green-300 text-sm font-medium">
              Currently running: <strong>{selectedScenario.name}</strong>
            </span>
            <ChevronRight size={16} className="text-green-400 ml-auto" />
          </div>
        )}

        {/* Category Filter */}
        <div className="flex gap-2 mb-6 flex-wrap">
          <button
            onClick={() => setSelectedCategory('all')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all border ${
              selectedCategory === 'all'
                ? 'bg-white text-slate-900 border-white'
                : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
            }`}
          >
            All Scenarios
          </button>
          {CATEGORY_ORDER.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all border ${
                selectedCategory === cat
                  ? 'bg-white text-slate-900 border-white'
                  : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
              }`}
            >
              {CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>

        {/* Scenario grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((scenario) => (
            <ScenarioCard
              key={scenario.id}
              scenario={scenario}
              onStart={() => startSimulation(scenario)}
              isActive={selectedScenario?.id === scenario.id && isRunning}
              score={scoreMap.get(scenario.id)}
            />
          ))}
          {customScenarios.length > 0 && (
            <>
              {customScenarios.map((cs) => (
                <ScenarioCard
                  key={cs.id}
                  scenario={customScenarioToRuntime(cs)}
                  onStart={() => startSimulation(customScenarioToRuntime(cs))}
                  isActive={selectedScenario?.id === cs.id && isRunning}
                  score={scoreMap.get(cs.id)}
                  isCustom
                />
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function ScenarioCard({
  scenario,
  onStart,
  isActive,
  score,
  isCustom,
}: {
  scenario: Scenario;
  onStart: () => void;
  isActive: boolean;
  score?: ScenarioScore;
  isCustom?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div
      className={`rounded-xl border transition-all duration-200 overflow-hidden ${
        isActive
          ? 'border-green-500/50 bg-green-900/20'
          : 'border-white/10 bg-white/5 hover:bg-white/8 hover:border-white/20'
      }`}
    >
      <div className="p-4">
        {/* Top row */}
        <div className="flex items-start justify-between mb-2">
          <div className="flex items-center gap-2">
            <span className="text-lg">{CATEGORY_ICONS[scenario.category]}</span>
            <span className="text-xs text-slate-500 uppercase tracking-wider">{CATEGORY_LABELS[scenario.category]}</span>
            {isCustom && (
              <span className="text-xs px-1.5 py-0.5 rounded bg-indigo-500/30 text-indigo-300 font-semibold">
                Custom
              </span>
            )}
          </div>
          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${DIFFICULTY_COLORS[scenario.difficulty]}`}>
            {scenario.difficulty}
          </span>
        </div>

        {/* Name + Completion badge */}
        <div className="flex items-start justify-between gap-2 mb-1.5">
          <h3 className="font-bold text-white text-sm leading-tight flex-1">{scenario.name}</h3>
          {score && (
            <div className="flex items-center gap-1">
              <CheckCircle size={14} className="text-green-400 flex-shrink-0" />
              <span className="text-xs font-semibold text-green-400">{score.highestScore}</span>
            </div>
          )}
        </div>
        <p className="text-xs text-slate-400 leading-relaxed">{scenario.description}</p>

        {/* Patient info */}
        <div className="mt-3 flex items-center gap-3 text-xs text-slate-500">
          <span>{scenario.patientInfo.name}</span>
          <span>·</span>
          <span>{scenario.patientInfo.age}yo</span>
          <span>·</span>
          <span>ASA {scenario.patientInfo.asa}</span>
        </div>

        {/* Hints toggle */}
        {scenario.hints.length > 0 && (
          <button
            onClick={() => setExpanded(!expanded)}
            className="mt-2 text-xs text-slate-500 hover:text-slate-300 flex items-center gap-1 transition-colors"
          >
            <Star size={10} />
            {expanded ? 'Hide hints' : 'Show hints'}
          </button>
        )}

        {expanded && (
          <div className="mt-2 space-y-1">
            {scenario.hints.map((hint, i) => (
              <div key={i} className="flex gap-1.5 text-xs text-amber-300/80">
                <AlertTriangle size={10} className="flex-shrink-0 mt-0.5" />
                <span>{hint}</span>
              </div>
            ))}
          </div>
        )}

        {/* Start button */}
        <button
          onClick={onStart}
          className={`mt-3 w-full py-2 rounded-lg text-xs font-bold transition-all ${
            isActive
              ? 'bg-green-600 text-white'
              : 'bg-blue-600 hover:bg-blue-500 text-white'
          }`}
        >
          {isActive ? 'Running — Click to Restart' : 'Start Scenario'}
        </button>
      </div>
    </div>
  );
}
