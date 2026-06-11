import { useState, useMemo, useEffect } from 'react';
import { ChevronRight, CheckCircle2, Lightbulb } from 'lucide-react';
import { useSim } from '../context/SimulationContext';
import { useAuth } from '../auth/AuthContext';
import { SCENARIOS } from '../data/scenarios';
import { Scenario, ScenarioCategory, ScenarioScore, CustomScenario } from '../types';
import { db } from '../lib/firebase';
import { collection, getDocs } from 'firebase/firestore';
import { listPersonalScenarios, customScenarioToRuntime } from '../lib/customScenarios';

// ─── Channel system ─────────────────────────────────────────────────────────
// Each category maps to a real patient-monitor channel: its colour and its
// waveform are the ones a trainee would see on the screen for that organ
// system. The trace on each card is the category.

const CATEGORY_LABELS: Record<ScenarioCategory, string> = {
  airway: 'Airway / Respiratory',
  cardiovascular: 'Cardiovascular',
  metabolic: 'Metabolic',
  neuro: 'Neurological',
  routine: 'Routine',
};

interface Channel {
  color: string;       // monitor channel colour
  dim: string;         // same colour at low alpha for fills/borders
  path: string;        // waveform path, viewBox 0 0 240 28
  label: string;       // what the waveform actually is
}

const CHANNELS: Record<ScenarioCategory, Channel> = {
  // SpO₂ plethysmograph — cyan
  airway: {
    color: '#33C5E8',
    dim: 'rgba(51,197,232,',
    path: 'M0,22 C8,22 10,6 18,6 C24,6 24,14 28,14 C32,14 32,10 36,12 C42,16 46,22 60,22 C68,22 70,6 78,6 C84,6 84,14 88,14 C92,14 92,10 96,12 C102,16 106,22 120,22 C128,22 130,6 138,6 C144,6 144,14 148,14 C152,14 152,10 156,12 C162,16 166,22 180,22 C188,22 190,6 198,6 C204,6 204,14 208,14 C212,14 212,10 216,12 C222,16 226,22 240,22',
    label: 'SpO₂ pleth',
  },
  // Arterial pressure wave — red
  cardiovascular: {
    color: '#FF5A66',
    dim: 'rgba(255,90,102,',
    path: 'M0,23 L6,23 C10,23 11,5 16,5 C21,5 22,15 26,15 C29,15 29,11 32,13 C37,17 42,22 56,23 L66,23 C70,23 71,5 76,5 C81,5 82,15 86,15 C89,15 89,11 92,13 C97,17 102,22 116,23 L126,23 C130,23 131,5 136,5 C141,5 142,15 146,15 C149,15 149,11 152,13 C157,17 162,22 176,23 L186,23 C190,23 191,5 196,5 C201,5 202,15 206,15 C209,15 209,11 212,13 C217,17 222,22 236,23 L240,23',
    label: 'ABP',
  },
  // Capnograph plateau — amber
  metabolic: {
    color: '#F5B83D',
    dim: 'rgba(245,184,61,',
    path: 'M0,24 L18,24 L24,7 L52,5 L58,24 L78,24 L84,7 L112,5 L118,24 L138,24 L144,7 L172,5 L178,24 L198,24 L204,7 L232,5 L240,8',
    label: 'EtCO₂',
  },
  // Processed EEG — violet
  neuro: {
    color: '#B08CFF',
    dim: 'rgba(176,140,255,',
    path: 'M0,14 L8,12 L14,18 L20,8 L26,16 L32,11 L40,19 L46,9 L52,15 L60,12 L66,20 L72,7 L80,14 L86,17 L92,10 L100,16 L106,8 L114,18 L120,13 L128,9 L134,19 L140,12 L148,16 L154,7 L162,15 L168,11 L176,18 L182,9 L190,14 L196,19 L204,8 L210,16 L218,12 L224,17 L232,10 L240,14',
    label: 'EEG',
  },
  // Normal sinus ECG — green
  routine: {
    color: '#2FE08A',
    dim: 'rgba(47,224,138,',
    path: 'M0,16 L22,16 L26,13 L30,16 L40,16 L43,16 L45,4 L47,25 L49,16 L56,16 L60,12 L64,16 L82,16 L86,13 L90,16 L100,16 L103,16 L105,4 L107,25 L109,16 L116,16 L120,12 L124,16 L142,16 L146,13 L150,16 L160,16 L163,16 L165,4 L167,25 L169,16 L176,16 L180,12 L184,16 L202,16 L206,13 L210,16 L220,16 L223,16 L225,4 L227,25 L229,16 L236,16 L240,16',
    label: 'ECG II',
  },
};

const CUSTOM_CHANNEL: Channel = CHANNELS.routine;

// Alarm-priority convention: low / medium / high
const DIFFICULTY: Record<Scenario['difficulty'], { bars: number; color: string; label: string }> = {
  beginner: { bars: 1, color: '#2FE08A', label: 'BEGINNER' },
  intermediate: { bars: 2, color: '#F5B83D', label: 'INTERMED' },
  advanced: { bars: 3, color: '#FF5A66', label: 'ADVANCED' },
};

const CATEGORY_ORDER: ScenarioCategory[] = ['routine', 'airway', 'cardiovascular', 'metabolic', 'neuro'];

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
