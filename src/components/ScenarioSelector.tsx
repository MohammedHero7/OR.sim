import { useState, useMemo, useEffect } from 'react';
import { ChevronRight, CheckCircle2, Lightbulb } from 'lucide-react';
import { useSim } from '../context/SimulationContext';
import { useAuth } from '../auth/AuthContext';
import { SCENARIOS } from '../data/scenarios';
import { Scenario, ScenarioCategory, ScenarioScore, CustomScenario } from '../types';
import { db } from '../lib/firebase';
import { collection, getDocs } from 'firebase/firestore';
import { listPersonalScenarios, customScenarioToRuntime } from '../lib/customScenarios';
import { CATEGORY_LABELS, CHANNELS, CUSTOM_CHANNEL, DIFFICULTY, CATEGORY_ORDER } from '../data/scenarioMeta';

// ─── Selector ───────────────────────────────────────────────────────────────

export default function ScenarioSelector() {
  const { startSimulation, isRunning, selectedScenario } = useSim();
  const { user } = useAuth();
  const [selectedCategory, setSelectedCategory] = useState<ScenarioCategory | 'all'>('all');
  const [scores, setScores] = useState<ScenarioScore[]>([]);
  const [customScenarios, setCustomScenarios] = useState<CustomScenario[]>([]);
  const [, setLoading] = useState(true);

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

        const scenarios = await listPersonalScenarios(user.id);
        setCustomScenarios(scenarios);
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

  const customRuntime = useMemo(
    () => customScenarios.map((cs) => ({ scenario: customScenarioToRuntime(cs), custom: true })),
    [customScenarios]
  );

  const allCards = useMemo(
    () => [
      ...SCENARIOS.map((s) => ({ scenario: s, custom: false })),
      ...customRuntime,
    ],
    [customRuntime]
  );

  const filtered = selectedCategory === 'all'
    ? allCards
    : allCards.filter((c) => c.scenario.category === selectedCategory);

  const counts = useMemo(() => {
    const m = new Map<ScenarioCategory, number>();
    for (const c of allCards) m.set(c.scenario.category, (m.get(c.scenario.category) ?? 0) + 1);
    return m;
  }, [allCards]);

  const completedCount = allCards.filter((c) => scoreMap.has(c.scenario.id)).length;

  return (
    <div className="min-h-screen bg-[#0A1212] flex flex-col">
      {/* Header — monitor status line */}
      <div className="border-b border-[rgba(148,196,189,0.12)] px-5 sm:px-8 pt-8 pb-6">
        <div className="max-w-6xl mx-auto">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="font-mono text-[11px] tracking-[0.25em] text-[#5E7A77] uppercase mb-2">
                Case library
              </div>
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#E8F2F0] leading-none">
                Select a case
              </h1>
            </div>
            <div className="font-mono text-xs text-[#5E7A77] flex items-center gap-4 pb-1">
              <span>
                <span className="text-[#9DB8B4]">{allCards.length}</span> CASES
              </span>
              <span className="text-[rgba(148,196,189,0.25)]">|</span>
              <span>
                <span className="text-[#2FE08A]">{completedCount}</span> COMPLETED
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="flex-1 max-w-6xl mx-auto w-full px-5 sm:px-8 py-6">
        {/* Active scenario notice */}
        {isRunning && selectedScenario && (
          <div className="mb-6 flex items-center gap-3 border border-[rgba(47,224,138,0.35)] bg-[rgba(47,224,138,0.07)] rounded-lg px-4 py-3">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#2FE08A] opacity-60" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#2FE08A]" />
            </span>
            <span className="text-sm text-[#9FF0C8]">
              Case in progress: <span className="font-semibold text-[#E8F2F0]">{selectedScenario.name}</span>
            </span>
            <ChevronRight size={16} className="text-[#2FE08A] ml-auto" />
          </div>
        )}

        {/* Channel rail — category filter */}
        <div className="flex gap-2 mb-7 flex-wrap" role="tablist" aria-label="Filter cases by system">
          <FilterChip
            active={selectedCategory === 'all'}
            onClick={() => setSelectedCategory('all')}
            label="All systems"
            count={allCards.length}
          />
          {CATEGORY_ORDER.map((cat) => (
            <FilterChip
              key={cat}
              active={selectedCategory === cat}
              onClick={() => setSelectedCategory(cat)}
              label={CATEGORY_LABELS[cat]}
              count={counts.get(cat) ?? 0}
              color={CHANNELS[cat].color}
            />
          ))}
        </div>

        {/* Case grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 pb-16">
          {filtered.map(({ scenario, custom }) => (
            <ScenarioCard
              key={scenario.id}
              scenario={scenario}
              onStart={() => startSimulation(scenario)}
              isActive={selectedScenario?.id === scenario.id && isRunning}
              score={scoreMap.get(scenario.id)}
              isCustom={custom}
            />
          ))}
          {filtered.length === 0 && (
            <div className="col-span-full py-16 text-center">
              <p className="font-mono text-sm text-[#5E7A77]">No cases in this system yet.</p>
              <button
                onClick={() => setSelectedCategory('all')}
                className="or-focus mt-3 text-sm text-[#33C5E8] hover:text-[#7FDCF2] transition-colors"
              >
                Show all systems
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Filter chip ────────────────────────────────────────────────────────────

function FilterChip({
  active,
  onClick,
  label,
  count,
  color,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  count: number;
  color?: string;
}) {
  return (
    <button
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`or-focus group flex items-center gap-2 px-3.5 py-2 rounded-md text-[13px] font-medium border transition-all duration-150 ${
        active
          ? 'bg-[#162424] text-[#E8F2F0] border-[rgba(148,196,189,0.35)]'
          : 'bg-transparent text-[#7E9A96] border-[rgba(148,196,189,0.12)] hover:border-[rgba(148,196,189,0.3)] hover:text-[#C4D8D5]'
      }`}
    >
      {color && (
        <span
          className="w-1.5 h-1.5 rounded-full transition-opacity"
          style={{ backgroundColor: color, opacity: active ? 1 : 0.55 }}
        />
      )}
      {label}
      <span className={`font-mono text-[10px] ${active ? 'text-[#9DB8B4]' : 'text-[#566F6C]'}`}>
        {count}
      </span>
    </button>
  );
}

// ─── Case card ──────────────────────────────────────────────────────────────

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
  const channel = isCustom ? CUSTOM_CHANNEL : (CHANNELS[scenario.category] ?? CHANNELS.routine);
  const diff = DIFFICULTY[scenario.difficulty];

  return (
    <div
      className={`group flex flex-col rounded-lg border overflow-hidden transition-all duration-200 bg-[#0F1A1A] ${
        isActive
          ? 'border-[rgba(47,224,138,0.5)]'
          : 'border-[rgba(148,196,189,0.12)] hover:border-[rgba(148,196,189,0.28)] hover:bg-[#121F1F]'
      }`}
    >
      {/* Channel trace — the card's identity */}
      <div
        className="relative h-9 border-b border-[rgba(148,196,189,0.1)] overflow-hidden"
        style={{ backgroundColor: `${channel.dim}0.05)` }}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 240 28"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full"
        >
          <path
            d={channel.path}
            fill="none"
            stroke={`${channel.dim}0.22)`}
            strokeWidth="1.5"
          />
          <path
            d={channel.path}
            fill="none"
            stroke={channel.color}
            strokeWidth="1.5"
            className="or-trace"
            style={{ opacity: isActive ? 1 : 0.85 }}
          />
        </svg>
        <span
          className="absolute top-1.5 right-2.5 font-mono text-[9px] tracking-[0.15em]"
          style={{ color: `${channel.dim}0.8)` }}
        >
          {channel.label}
        </span>
      </div>

      <div className="flex flex-col flex-1 p-4">
        {/* Eyebrow: system + difficulty */}
        <div className="flex items-center justify-between mb-2.5">
          <div className="flex items-center gap-2">
            <span
              className="font-mono text-[10px] tracking-[0.2em] uppercase"
              style={{ color: channel.color }}
            >
              {CATEGORY_LABELS[scenario.category] ?? scenario.category}
            </span>
            {isCustom && (
              <span className="font-mono text-[9px] tracking-wider px-1.5 py-0.5 rounded-sm bg-[rgba(148,196,189,0.1)] text-[#9DB8B4]">
                CUSTOM
              </span>
            )}
          </div>
          <DifficultyMeter bars={diff.bars} color={diff.color} label={diff.label} />
        </div>

        {/* Name + completion */}
        <div className="flex items-start justify-between gap-3 mb-1.5">
          <h3 className="font-display font-bold text-[#E8F2F0] text-[15px] leading-snug flex-1">
            {scenario.name}
          </h3>
          {score && (
            <div
              className="flex items-center gap-1 flex-shrink-0 mt-0.5"
              title={`Best score: ${score.highestScore}`}
            >
              <CheckCircle2 size={13} className="text-[#2FE08A]" />
              <span className="font-mono text-xs font-semibold text-[#2FE08A]">
                {score.highestScore}
              </span>
            </div>
          )}
        </div>
        <p className="text-[13px] text-[#7E9A96] leading-relaxed">{scenario.description}</p>

        {/* Patient chart line */}
        <div className="mt-3 pt-3 border-t border-[rgba(148,196,189,0.08)] font-mono text-[11px] text-[#6B8783] flex items-center gap-2 flex-wrap">
          <span className="text-[#9DB8B4]">{scenario.patientInfo.name}</span>
          <span className="text-[rgba(148,196,189,0.25)]">/</span>
          <span>{scenario.patientInfo.age}y</span>
          <span className="text-[rgba(148,196,189,0.25)]">/</span>
          <span>{scenario.patientInfo.weight}kg</span>
          <span className="text-[rgba(148,196,189,0.25)]">/</span>
          <span>ASA {['I', 'II', 'III', 'IV', 'V'][scenario.patientInfo.asa - 1] ?? scenario.patientInfo.asa}</span>
        </div>

        {/* Hints */}
        {scenario.hints.length > 0 && (
          <button
            onClick={() => setExpanded(!expanded)}
            aria-expanded={expanded}
            className="or-focus mt-2.5 self-start flex items-center gap-1.5 text-[11px] text-[#6B8783] hover:text-[#C4D8D5] transition-colors"
          >
            <Lightbulb size={11} />
            {expanded ? 'Hide hints' : `${scenario.hints.length} hint${scenario.hints.length > 1 ? 's' : ''}`}
          </button>
        )}
        {expanded && (
          <ul className="mt-2 space-y-1.5">
            {scenario.hints.map((hint, i) => (
              <li key={i} className="flex gap-2 text-xs text-[#D8C089] leading-relaxed">
                <span className="font-mono text-[10px] text-[#8A7A4F] flex-shrink-0 mt-0.5">{i + 1}.</span>
                <span>{hint}</span>
              </li>
            ))}
          </ul>
        )}

        {/* Start */}
        <button
          onClick={onStart}
          className={`or-focus mt-4 w-full py-2 rounded-md text-xs font-semibold tracking-wide transition-all duration-150 border ${
            isActive
              ? 'bg-[rgba(47,224,138,0.12)] border-[rgba(47,224,138,0.5)] text-[#2FE08A] hover:bg-[rgba(47,224,138,0.2)]'
              : 'bg-transparent border-[rgba(148,196,189,0.2)] text-[#C4D8D5] hover:bg-[#2FE08A] hover:border-[#2FE08A] hover:text-[#06140D]'
          }`}
        >
          {isActive ? 'Running — restart case' : 'Begin case'}
        </button>
      </div>
    </div>
  );
}

// ─── Difficulty meter — alarm-priority bars ─────────────────────────────────

function DifficultyMeter({ bars, color, label }: { bars: number; color: string; label: string }) {
  return (
    <div className="flex items-center gap-1.5" title={`Difficulty: ${label.toLowerCase()}`}>
      <div className="flex items-end gap-[3px]" aria-hidden="true">
        {[1, 2, 3].map((i) => (
          <span
            key={i}
            className="w-[3px] rounded-sm"
            style={{
              height: 4 + i * 3,
              backgroundColor: i <= bars ? color : 'rgba(148,196,189,0.15)',
            }}
          />
        ))}
      </div>
      <span className="font-mono text-[9px] tracking-[0.15em]" style={{ color }}>
        {label}
      </span>
    </div>
  );
}
