import { useState, useMemo, useEffect } from 'react';
import { Activity, ChevronRight, Star, AlertTriangle, BookOpen, CheckCircle, Zap, Heart, Brain } from 'lucide-react';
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
  beginner: 'bg-emerald-100 text-emerald-800',
  intermediate: 'bg-amber-100 text-amber-800',
  advanced: 'bg-rose-100 text-rose-800',
};

const DIFFICULTY_GRADIENTS: Record<Scenario['difficulty'], string> = {
  beginner: 'from-emerald-500/20 to-emerald-500/5',
  intermediate: 'from-amber-500/20 to-amber-500/5',
  advanced: 'from-rose-500/20 to-rose-500/5',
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
    <div className="min-h-screen bg-gradient-to-br from-blue-950 via-slate-900 to-slate-950 flex flex-col overflow-hidden">
      {/* Animated background effects */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl animate-pulse" />
        <div className="absolute -bottom-32 right-1/4 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl animate-pulse" />
      </div>

      {/* Hero Header */}
      <div className="relative z-10 bg-gradient-to-b from-white/5 to-transparent backdrop-blur-sm border-b border-white/10 px-8 py-8 sm:py-12">
        <div className="max-w-6xl mx-auto">
          <div className="flex items-start justify-between gap-4 mb-6">
            <div>
              <div className="flex items-center gap-3 mb-3">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-400 to-blue-500 flex items-center justify-center shadow-lg">
                  <Heart size={28} className="text-white" />
                </div>
                <div>
                  <h1 className="text-4xl font-black text-transparent bg-clip-text bg-gradient-to-r from-emerald-300 via-blue-300 to-white tracking-tight">MedSick</h1>
                  <p className="text-sm text-slate-300 mt-0.5">OR Simulator • High-Fidelity Training</p>
                </div>
              </div>
            </div>
            <div className="text-right">
              <p className="text-2xl font-bold text-emerald-300">{SCENARIOS.length + customScenarios.length}</p>
              <p className="text-xs text-slate-400 uppercase tracking-wider">Scenarios</p>
            </div>
          </div>

          {/* Active scenario banner */}
          {isRunning && selectedScenario && (
            <div className="mb-4 flex items-center gap-3 bg-gradient-to-r from-emerald-500/30 to-emerald-500/10 border border-emerald-400/50 rounded-xl px-4 py-3 backdrop-blur-sm">
              <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <div className="flex-1">
                <p className="text-emerald-200 text-sm font-semibold">
                  Now Running: <span className="text-white">{selectedScenario.name}</span>
                </p>
              </div>
              <Zap size={18} className="text-emerald-400" />
            </div>
          )}
        </div>
      </div>

      {/* Main content */}
      <div className="relative z-10 flex-1 overflow-y-auto">
        <div className="max-w-7xl mx-auto px-8 py-8">
          {/* Category Tabs */}
          <div className="mb-8">
            <p className="text-xs uppercase tracking-widest text-slate-400 font-semibold mb-3">Choose Difficulty</p>
            <div className="flex gap-2 flex-wrap">
              <button
                onClick={() => setSelectedCategory('all')}
                className={`px-5 py-2.5 rounded-lg text-sm font-semibold transition-all transform hover:scale-105 ${
                  selectedCategory === 'all'
                    ? 'bg-white text-slate-900 shadow-lg shadow-white/20'
                    : 'bg-white/10 text-slate-200 border border-white/20 hover:bg-white/20'
                }`}
              >
                All Scenarios
              </button>
              {CATEGORY_ORDER.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-5 py-2.5 rounded-lg text-sm font-semibold transition-all transform hover:scale-105 flex items-center gap-2 ${
                    selectedCategory === cat
                      ? 'bg-white text-slate-900 shadow-lg shadow-white/20'
                      : 'bg-white/10 text-slate-200 border border-white/20 hover:bg-white/20'
                  }`}
                >
                  <span>{CATEGORY_ICONS[cat]}</span>
                  {CATEGORY_LABELS[cat]}
                </button>
              ))}
            </div>
          </div>

          {/* Scenarios Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {filtered.map((scenario) => (
              <ScenarioCard
                key={scenario.id}
                scenario={scenario}
                onStart={() => startSimulation(scenario)}
                isActive={selectedScenario?.id === scenario.id && isRunning}
                score={scoreMap.get(scenario.id)}
              />
            ))}
            {customScenarios.length > 0 &&
              customScenarios.map((cs) => (
                <ScenarioCard
                  key={cs.id}
                  scenario={customScenarioToRuntime(cs)}
                  onStart={() => startSimulation(customScenarioToRuntime(cs))}
                  isActive={selectedScenario?.id === cs.id && isRunning}
                  score={scoreMap.get(cs.id)}
                  isCustom
                />
              ))}
          </div>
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
      className={`rounded-xl border transition-all duration-300 overflow-hidden transform hover:scale-105 ${
        isActive
          ? 'border-emerald-400/80 bg-gradient-to-br from-emerald-900/40 to-emerald-800/20 shadow-lg shadow-emerald-500/20'
          : `border-white/20 bg-gradient-to-br ${DIFFICULTY_GRADIENTS[scenario.difficulty]} hover:border-white/30 shadow-lg shadow-white/5`
      }`}
    >
      <div className="p-5">
        {/* Top row */}
        <div className="flex items-start justify-between mb-3">
          <div className="flex items-center gap-2">
            <span className="text-xl">{CATEGORY_ICONS[scenario.category]}</span>
            <span className="text-xs text-slate-300 uppercase tracking-wider font-semibold">{CATEGORY_LABELS[scenario.category]}</span>
            {isCustom && (
              <span className="text-xs px-2 py-0.5 rounded-full bg-purple-500/40 text-purple-200 font-bold">
                ✨ Custom
              </span>
            )}
          </div>
          <span className={`text-xs px-3 py-1 rounded-full font-bold ${DIFFICULTY_COLORS[scenario.difficulty]}`}>
            {scenario.difficulty}
          </span>
        </div>

        {/* Name + Completion badge */}
        <div className="flex items-start justify-between gap-2 mb-2">
          <h3 className="font-bold text-white text-base leading-tight flex-1">{scenario.name}</h3>
          {score && (
            <div className="flex items-center gap-1 bg-emerald-500/30 px-2 py-1 rounded-lg">
              <CheckCircle size={14} className="text-emerald-300 flex-shrink-0" />
              <span className="text-xs font-bold text-emerald-300">{score.highestScore}%</span>
            </div>
          )}
        </div>
        <p className="text-xs text-slate-300 leading-relaxed">{scenario.description}</p>

        {/* Patient info */}
        <div className="mt-3 flex items-center gap-3 text-xs text-slate-400 bg-white/5 px-2.5 py-1.5 rounded-lg">
          <span className="font-semibold text-slate-300">{scenario.patientInfo.name}</span>
          <span className="text-slate-500">·</span>
          <span>{scenario.patientInfo.age}yo</span>
          <span className="text-slate-500">·</span>
          <span>ASA {scenario.patientInfo.asa}</span>
        </div>

        {/* Hints toggle */}
        {scenario.hints.length > 0 && (
          <button
            onClick={() => setExpanded(!expanded)}
            className="mt-3 text-xs text-amber-400 hover:text-amber-300 flex items-center gap-1 transition-colors font-semibold"
          >
            <Star size={12} className={`transition-transform ${expanded ? 'rotate-180' : ''}`} />
            {expanded ? 'Hide hints' : 'Show hints'}
          </button>
        )}

        {expanded && (
          <div className="mt-2 space-y-1.5 bg-amber-950/30 rounded-lg p-2.5 border border-amber-500/20">
            {scenario.hints.map((hint, i) => (
              <div key={i} className="flex gap-2 text-xs text-amber-200">
                <AlertTriangle size={12} className="flex-shrink-0 mt-0.5 text-amber-400" />
                <span>{hint}</span>
              </div>
            ))}
          </div>
        )}

        {/* Start button */}
        <button
          onClick={onStart}
          className={`mt-4 w-full py-2.5 rounded-lg text-xs font-bold transition-all transform hover:scale-105 ${
            isActive
              ? 'bg-gradient-to-r from-emerald-500 to-emerald-600 text-white shadow-lg shadow-emerald-500/30'
              : 'bg-gradient-to-r from-blue-500 to-blue-600 text-white shadow-lg shadow-blue-500/30 hover:shadow-blue-500/50'
          }`}
        >
          {isActive ? '✓ Running — Click to Restart' : 'Start Scenario'}
        </button>
      </div>
    </div>
  );
}
