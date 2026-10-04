import { useMemo, useState } from 'react';
import { FilePlus2, Search, ArrowRight } from 'lucide-react';
import { SCENARIOS } from '../../../data/scenarios';
import { CATEGORY_LABELS, CATEGORY_ORDER, CHANNELS, DIFFICULTY } from '../../../data/scenarioMeta';
import { ScenarioDraft, blankDraft, draftFromBuiltIn } from '../../../data/scenarioAuthoring';
import { Scenario, ScenarioCategory } from '../../../types';
import DescribePanel from './DescribePanel';
import { DifficultyMeter, Trace } from './fields';
import { eyebrowCls, inputCls } from './theme';

export default function TemplateGallery({ onPick, focusDescribe }: { onPick: (draft: ScenarioDraft) => void; focusDescribe?: boolean }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ScenarioCategory | 'all'>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SCENARIOS.filter(
      (s) =>
        (category === 'all' || s.category === category) &&
        (!q ||
          s.name.toLowerCase().includes(q) ||
          s.description.toLowerCase().includes(q) ||
          s.patientInfo.procedure.toLowerCase().includes(q))
    );
  }, [query, category]);

  return (
    <div className="or-scroll flex-1 overflow-y-auto">
      <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8">
        <div className={`${eyebrowCls} mb-2`}>New scenario</div>
        <h2 className="font-display text-3xl font-bold leading-tight text-[#E8F2F0]">How would you like to start?</h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#7E9A96]">
          Describe the case and let the generator draft it, begin from a blank chart, or adapt a case from the library.
          Everything stays editable before you save.
        </p>

        <div className="mt-7">
          <DescribePanel onPick={onPick} autoFocus={focusDescribe} highlight={focusDescribe} />
        </div>

        <button
          type="button"
          onClick={() => onPick(blankDraft())}
          className="or-focus group mt-4 flex w-full items-center gap-4 rounded-lg border border-[rgba(47,224,138,0.35)] bg-[rgba(47,224,138,0.06)] p-5 text-left transition-colors hover:bg-[rgba(47,224,138,0.11)]"
        >
          <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg bg-[rgba(47,224,138,0.15)] text-[#2FE08A]">
            <FilePlus2 size={22} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-display text-base font-bold text-[#E8F2F0]">Blank scenario</span>
            <span className="block text-sm text-[#7E9A96]">A healthy adult on room air with an empty timeline.</span>
          </span>
          <ArrowRight size={18} className="text-[#2FE08A] transition-transform group-hover:translate-x-0.5" />
        </button>

        <div className="mt-10 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h3 className="font-display text-lg font-bold text-[#E8F2F0]">Adapt a library case</h3>
            <p className="text-xs text-[#6B8783]">{SCENARIOS.length} cases in the library</p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#5E7A77]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search cases or procedures"
              aria-label="Search library cases"
              className={`${inputCls} pl-9`}
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label="Filter by system">
          {(['all', ...CATEGORY_ORDER] as const).map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(cat)}
                className={`or-focus flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'border-[rgba(148,196,189,0.35)] bg-[#162424] text-[#E8F2F0]'
                    : 'border-[rgba(148,196,189,0.12)] text-[#7E9A96] hover:border-[rgba(148,196,189,0.3)] hover:text-[#C4D8D5]'
                }`}
              >
                {cat !== 'all' && <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: CHANNELS[cat].color }} />}
                {cat === 'all' ? 'All systems' : CATEGORY_LABELS[cat]}
              </button>
            );
          })}
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 pb-6 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((s) => (
            <TemplateCard key={s.id} scenario={s} onPick={() => onPick(draftFromBuiltIn(s))} />
          ))}
          {filtered.length === 0 && (
            <p className="col-span-full py-12 text-center font-mono text-sm text-[#5E7A77]">No library cases match that search.</p>
          )}
        </div>
      </div>
    </div>
  );
}

function TemplateCard({ scenario, onPick }: { scenario: Scenario; onPick: () => void }) {
  const ch = CHANNELS[scenario.category] ?? CHANNELS.routine;
  const diff = DIFFICULTY[scenario.difficulty];
  return (
    <button
      type="button"
      onClick={onPick}
      className="or-focus group flex flex-col overflow-hidden rounded-lg border border-[rgba(148,196,189,0.12)] bg-[#0F1A1A] text-left transition-colors hover:border-[rgba(148,196,189,0.3)] hover:bg-[#121F1F]"
    >
      <div className="relative h-7 border-b border-[rgba(148,196,189,0.08)]" style={{ backgroundColor: `${ch.dim}0.05)` }}>
        <Trace path={ch.path} color={ch.color} dim={ch.dim} className="absolute inset-0 h-full w-full opacity-80" />
      </div>
      <div className="flex flex-1 flex-col p-4">
        <div className="mb-2 flex items-center justify-between">
          <span className="font-mono text-[10px] uppercase tracking-[0.18em]" style={{ color: ch.color }}>
            {CATEGORY_LABELS[scenario.category]}
          </span>
          <DifficultyMeter bars={diff.bars} color={diff.color} label={diff.label} />
        </div>
        <div className="font-display text-[15px] font-bold leading-snug text-[#E8F2F0]">{scenario.name}</div>
        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#7E9A96]">{scenario.description}</p>
        <div className="mt-auto flex items-center justify-between pt-3 font-mono text-[11px] text-[#6B8783]">
          <span className="truncate">
            {scenario.patientInfo.age}y · {scenario.patientInfo.weight}kg · {scenario.patientInfo.procedure}
          </span>
          <span className="ml-2 flex-shrink-0 text-[#2FE08A] opacity-0 transition-opacity group-hover:opacity-100">Use →</span>
        </div>
      </div>
    </button>
  );
}
