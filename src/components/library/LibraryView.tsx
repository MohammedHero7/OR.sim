import { useState, useMemo, useEffect } from 'react';
import {
  BookOpen,
  Pill,
  Wind,
  Stethoscope,
  Search,
  ChevronRight,
  X,
  ZoomIn,
} from 'lucide-react';
import { MEDICATIONS } from '../../data/pharmacology';
import { AIRWAY_TECHNIQUES, ANESTHESIA_TYPES, AirwayTechnique, AnesthesiaType } from '../../data/library';
import { DRUG_DETAILS, pubchemImage } from '../../data/drugDetails';
import { findLibraryImage } from '../../lib/libraryImages';
import { Medication, MedCategory } from '../../types';

type Section = 'drugs' | 'airway' | 'anesthesia';

const DRUG_CATEGORY_LABELS: Record<MedCategory, string> = {
  induction: 'Induction / Hypnotics',
  opioid: 'Analgesics (Opioids)',
  paralytic: 'Muscle Relaxants',
  reversal: 'Reversals',
  vasopressor: 'Vasopressors / Inotropes',
  antiarrhythmic: 'Antiarrhythmics',
  volatile: 'Inhalation Agents',
  bronchodilator: 'Bronchodilators',
  emergency: 'Emergency Drugs',
  fluid: 'Fluids',
  other: 'Adjuncts',
};

const DRUG_CATEGORY_ORDER: MedCategory[] = [
  'induction',
  'opioid',
  'paralytic',
  'reversal',
  'volatile',
  'vasopressor',
  'antiarrhythmic',
  'bronchodilator',
  'emergency',
  'other',
];

export default function LibraryView() {
  const [section, setSection] = useState<Section>('drugs');

  return (
    <div className="h-full flex flex-col bg-gray-50 overflow-hidden">
      <div className="bg-white border-b border-gray-200 px-4 sm:px-8 py-5 flex-shrink-0">
        <div className="flex items-center gap-2 mb-3 text-blue-700">
          <BookOpen size={20} />
          <h1 className="text-xl font-bold">Library</h1>
          <span className="text-xs text-gray-500 font-normal">Reference content for trainees</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <SectionTab
            active={section === 'drugs'}
            onClick={() => setSection('drugs')}
            icon={<Pill size={14} />}
            label="Drugs"
            count={MEDICATIONS.length}
          />
          <SectionTab
            active={section === 'airway'}
            onClick={() => setSection('airway')}
            icon={<Wind size={14} />}
            label="Airway Techniques"
            count={AIRWAY_TECHNIQUES.length}
          />
          <SectionTab
            active={section === 'anesthesia'}
            onClick={() => setSection('anesthesia')}
            icon={<Stethoscope size={14} />}
            label="Types of Anesthesia"
            count={ANESTHESIA_TYPES.length}
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        {section === 'drugs' && <DrugsLibrary />}
        {section === 'airway' && <AirwayLibrary />}
        {section === 'anesthesia' && <AnesthesiaLibrary />}
      </div>
    </div>
  );
}

function SectionTab({
  active,
  onClick,
  icon,
  label,
  count,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  count: number;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold transition-colors
        ${active
          ? 'bg-blue-600 text-white border-blue-600'
          : 'bg-white text-gray-600 border-gray-300 hover:border-blue-300 hover:text-blue-700'}`}
    >
      {icon}
      {label}
      <span className={`text-xs ${active ? 'text-blue-100' : 'text-gray-400'}`}>({count})</span>
    </button>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// DRUGS
// ─────────────────────────────────────────────────────────────────────────────

function DrugsLibrary() {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Medication | null>(null);
  const [activeCategory, setActiveCategory] = useState<MedCategory | 'all'>('all');

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    return MEDICATIONS.filter((m) => {
      if (activeCategory !== 'all' && m.category !== activeCategory) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.classLabel?.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q)
      );
    });
  }, [query, activeCategory]);

  const groupedByCategory = useMemo(() => {
    const map: Record<string, Medication[]> = {};
    for (const m of filtered) {
      (map[m.category] ||= []).push(m);
    }
    return map;
  }, [filtered]);

  return (
    <div>
      {/* Search + filters */}
      <div className="mb-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-md">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, class, or vial label…"
            className="w-full pl-9 pr-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:border-blue-400 bg-white"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 mb-4">
        <CategoryChip
          label="All"
          active={activeCategory === 'all'}
          onClick={() => setActiveCategory('all')}
        />
        {DRUG_CATEGORY_ORDER.map((cat) => (
          <CategoryChip
            key={cat}
            label={DRUG_CATEGORY_LABELS[cat]}
            active={activeCategory === cat}
            onClick={() => setActiveCategory(cat)}
          />
        ))}
      </div>

      {/* Drug grid grouped by category */}
      {DRUG_CATEGORY_ORDER.map((cat) => {
        const meds = groupedByCategory[cat];
        if (!meds || !meds.length) return null;
        return (
          <div key={cat} className="mb-6">
            <h2 className="text-sm font-bold text-gray-500 uppercase tracking-wider mb-2">
              {DRUG_CATEGORY_LABELS[cat]}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {meds.map((m) => (
                <DrugCard key={m.id} med={m} onClick={() => setSelected(m)} />
              ))}
            </div>
          </div>
        );
      })}

      {filtered.length === 0 && (
        <div className="py-12 text-center text-sm text-gray-400">
          No drugs match "{query}".
        </div>
      )}

      {selected && <DrugDetailModal med={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}

function CategoryChip({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`text-xs px-2.5 py-1 rounded-full border transition-colors
        ${active
          ? 'bg-gray-900 text-white border-gray-900'
          : 'bg-white text-gray-600 border-gray-300 hover:border-gray-500'}`}
    >
      {label}
    </button>
  );
}

function DrugCard({ med, onClick }: { med: Medication; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="text-left bg-white rounded-lg border border-gray-200 hover:border-blue-400 hover:shadow-md transition-all overflow-hidden flex"
    >
      <DrugImage med={med} size="card" />
      <div className="flex-1 p-3 min-w-0">
        <div className="font-bold text-sm text-gray-800 truncate">{med.name}</div>
        <div className="text-xs text-gray-500 truncate">{med.classLabel ?? med.category}</div>
        <div className="text-xs text-gray-400 mt-1 truncate">{med.doseLabel}</div>
        <div className="flex items-center gap-1 text-xs text-blue-600 mt-1.5 font-semibold">
          Details <ChevronRight size={12} />
        </div>
      </div>
    </button>
  );
}

// Drug "image": prefers a local file from src/components/Images/Drugs/ when
// available (drop a file named, e.g., "Propofol.png" and it appears here
// automatically — see lib/libraryImages.ts).  Falls back to PubChem's
// chemical-structure PNG, and finally to a colour-coded SVG ampoule so the
// visual identity is never blank.  Override entirely by setting `med.imageUrl`.
//
// In the modal context, clicking the image opens an in-page lightbox so the
// trainee can see the full-resolution photo / structure without leaving the
// library.  Cards get a smaller, non-clickable variant so the whole card can
// remain a button.
function DrugImage({
  med,
  size,
  onZoom,
}: {
  med: Medication;
  size: 'card' | 'modal';
  onZoom?: (url: string, alt: string) => void;
}) {
  // 1. Local image, looked up by id / full name / first-word-of-name.
  const lookupName = med.name.split('(')[0].trim();
  const localUrl = findLibraryImage('drugs', med.id, med.name, lookupName);
  // 2. Fallback chain: explicit imageUrl → local → PubChem.
  const url = med.imageUrl ?? localUrl ?? pubchemImage(lookupName);
  const [errored, setErrored] = useState(false);

  const dim = size === 'card' ? { w: 64, h: 96 } : { w: 96, h: 128 };
  const isLocal = !!localUrl && url === localUrl;
  const clickable = size === 'modal' && !!onZoom && !errored;

  return (
    <div
      className={`flex items-center justify-center flex-shrink-0 relative group ${
        clickable ? 'cursor-zoom-in' : ''
      }`}
      style={{
        width: dim.w,
        height: dim.h,
        background: `linear-gradient(135deg, ${med.color}1a, ${med.color}55)`,
      }}
      onClick={clickable ? () => onZoom!(url, med.name) : undefined}
      title={clickable ? 'Click to enlarge' : undefined}
    >
      {errored ? (
        <DrugAmpouleSvg color={med.color} />
      ) : (
        <img
          src={url}
          alt={med.name}
          loading="lazy"
          onError={() => setErrored(true)}
          className="object-contain"
          style={{
            maxWidth: '92%',
            maxHeight: '92%',
            // Photos look natural — only blend chemical structures (PubChem).
            mixBlendMode: isLocal ? 'normal' : 'multiply',
          }}
        />
      )}
      {clickable && (
        <span
          className="absolute bottom-1 right-1 bg-black/60 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity"
          aria-hidden
        >
          <ZoomIn size={12} />
        </span>
      )}
    </div>
  );
}

function DrugAmpouleSvg({ color }: { color: string }) {
  return (
    <svg width="40" height="64" viewBox="0 0 32 56" fill="none">
      <path
        d="M12 2 L20 2 L20 8 L24 12 L24 50 Q24 54 20 54 L12 54 Q8 54 8 50 L8 12 L12 8 Z"
        fill={color}
        stroke="#444"
        strokeWidth="1"
        opacity="0.9"
      />
      <rect x="11" y="14" width="10" height="22" fill="white" opacity="0.45" />
      <rect x="11" y="42" width="10" height="2" fill="#444" opacity="0.3" />
    </svg>
  );
}

function DrugDetailModal({ med, onClose }: { med: Medication; onClose: () => void }) {
  const detail = DRUG_DETAILS[med.id];
  const [zoom, setZoom] = useState<{ src: string; alt: string } | null>(null);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-xl max-w-3xl w-full max-h-[92vh] overflow-y-auto shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-stretch border-b border-gray-200 sticky top-0 bg-white z-10">
          <DrugImage med={med} size="modal" onZoom={(src, alt) => setZoom({ src, alt })} />
          <div className="flex-1 p-4 flex items-center">
            <div className="flex-1 min-w-0">
              <h2 className="text-xl font-bold text-gray-900">{med.name}</h2>
              <div className="text-sm text-gray-500">{med.classLabel ?? med.category}</div>
              <div className="text-xs text-gray-400 mt-0.5">{med.description}</div>
            </div>
            <button onClick={onClose} className="text-gray-400 hover:text-gray-700 ml-2">
              <X size={20} />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-5 text-sm">
          {/* Pharmacological summary chips */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Info label="Dose" value={med.doseLabel} />
            <Info label="Onset" value={`${med.onset} s`} />
            <Info label="Duration" value={`${Math.round(med.duration / 60)} min`} />
            <Info label="Category" value={med.category} />
          </div>

          {detail?.mechanism && (
            <Section title="Mechanism of action">
              <p className="text-gray-700 leading-relaxed">{detail.mechanism}</p>
            </Section>
          )}

          {detail?.pharmacokinetics && (
            <Section title="Pharmacokinetics">
              <p className="text-gray-700 leading-relaxed">{detail.pharmacokinetics}</p>
            </Section>
          )}

          {detail?.indications && (
            <DetailBlock title="Indications" tone="emerald" items={detail.indications} />
          )}
          {detail?.contraindications && (
            <DetailBlock title="Contraindications" tone="rose" items={detail.contraindications} />
          )}
          {detail?.sideEffects && (
            <DetailBlock title="Side effects" tone="amber" items={detail.sideEffects} />
          )}
          {detail?.complications && (
            <DetailBlock title="Complications" tone="rose" items={detail.complications} />
          )}
          {detail?.monitoring && (
            <DetailBlock title="Monitoring" tone="blue" items={detail.monitoring} />
          )}
          {detail?.pearls && (
            <DetailBlock title="Clinical pearls" tone="violet" items={detail.pearls} />
          )}

          {!detail && med.details && (
            <Section title="Clinical pharmacology">
              <p className="text-gray-700 leading-relaxed">{med.details}</p>
            </Section>
          )}

          {!detail && (
            <p className="text-xs text-gray-400 italic">
              Detailed library entry not yet authored for this drug.
            </p>
          )}
        </div>
      </div>
      {zoom && <Lightbox src={zoom.src} alt={zoom.alt} onClose={() => setZoom(null)} />}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-1.5">{title}</h3>
      {children}
    </div>
  );
}

const TONE_CLASSES: Record<string, string> = {
  emerald: 'text-emerald-800 bg-emerald-50 border-emerald-200',
  rose: 'text-rose-800 bg-rose-50 border-rose-200',
  amber: 'text-amber-800 bg-amber-50 border-amber-200',
  blue: 'text-blue-800 bg-blue-50 border-blue-200',
  violet: 'text-violet-800 bg-violet-50 border-violet-200',
};

function DetailBlock({
  title,
  items,
  tone,
}: {
  title: string;
  items: string[];
  tone: keyof typeof TONE_CLASSES;
}) {
  if (!items.length) return null;
  return (
    <div className={`rounded-lg border p-3 ${TONE_CLASSES[tone]}`}>
      <h3 className="text-xs font-bold uppercase tracking-wider mb-1.5">{title}</h3>
      <ul className="text-sm space-y-1 list-disc pl-5">
        {items.map((it, i) => (
          <li key={i}>{it}</li>
        ))}
      </ul>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs uppercase text-gray-400 tracking-wider">{label}</div>
      <div className="text-sm font-semibold text-gray-800">{value}</div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// AIRWAY TECHNIQUES
// ─────────────────────────────────────────────────────────────────────────────

function AirwayLibrary() {
  const [selected, setSelected] = useState<AirwayTechnique | null>(null);

  return (
    <div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {AIRWAY_TECHNIQUES.map((t) => (
          <button
            key={t.id}
            onClick={() => setSelected(t)}
            className="text-left bg-white rounded-lg border border-gray-200 hover:border-blue-400 hover:shadow-md transition-all p-4"
          >
            <LibraryThumb folder="airway" id={t.id} name={t.name}
              fallbackEmoji={t.imageEmoji} fallbackBg={t.imageColor} size="card" />
            <div className="font-bold text-gray-900 mt-2">{t.name}</div>
            <div className="text-xs text-gray-500 mb-2 capitalize">{t.category}</div>
            <p className="text-xs text-gray-600 line-clamp-3">{t.shortDescription}</p>
            <div className="flex items-center gap-1 text-xs text-blue-600 mt-2 font-semibold">
              Procedure & complications <ChevronRight size={12} />
            </div>
          </button>
        ))}
      </div>
      {selected && <AirwayDetailModal item={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}

function AirwayDetailModal({ item, onClose }: { item: AirwayTechnique; onClose: () => void }) {
  const [zoom, setZoom] = useState<{ src: string; alt: string } | null>(null);
  return (
    <DetailModal onClose={onClose}>
      <div className="flex items-start gap-4 p-5 border-b border-gray-200">
        <LibraryThumb
          folder="airway"
          id={item.id}
          name={item.name}
          fallbackEmoji={item.imageEmoji}
          fallbackBg={item.imageColor}
          size="modal"
          onZoom={(src, alt) => setZoom({ src, alt })}
        />
        <div className="flex-1">
          <h2 className="text-xl font-bold text-gray-900">{item.name}</h2>
          <div className="text-xs text-gray-500 capitalize">{item.category} airway</div>
          <p className="text-sm text-gray-600 mt-2">{item.shortDescription}</p>
        </div>
        <button onClick={onClose} className="text-gray-400 hover:text-gray-700">
          <X size={20} />
        </button>
      </div>
      <div className="p-5 space-y-4 text-sm">
        <DetailList title="Indications" color="emerald" items={item.indications} />
        <DetailList title="Contraindications" color="rose" items={item.contraindications} />
        <DetailList title="Procedure" color="blue" items={item.procedure} ordered />
        <DetailList title="Complications" color="amber" items={item.complications} />
      </div>
      {zoom && <Lightbox src={zoom.src} alt={zoom.alt} onClose={() => setZoom(null)} />}
    </DetailModal>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// ANESTHESIA TYPES
// ─────────────────────────────────────────────────────────────────────────────

function AnesthesiaLibrary() {
  const [selected, setSelected] = useState<AnesthesiaType | null>(null);

  return (
    <div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {ANESTHESIA_TYPES.map((t) => (
          <button
            key={t.id}
            onClick={() => setSelected(t)}
            className="text-left bg-white rounded-lg border border-gray-200 hover:border-blue-400 hover:shadow-md transition-all p-4"
          >
            <LibraryThumb folder="anesthesia" id={t.id} name={t.name}
              fallbackEmoji={t.imageEmoji} fallbackBg={t.imageColor} size="card" />
            <div className="font-bold text-gray-900 mt-2">{t.name}</div>
            <div className="text-xs text-gray-500 mb-2 capitalize">{t.category}</div>
            <p className="text-xs text-gray-600 line-clamp-3">{t.shortDescription}</p>
            <div className="flex items-center gap-1 text-xs text-blue-600 mt-2 font-semibold">
              Components & trade-offs <ChevronRight size={12} />
            </div>
          </button>
        ))}
      </div>
      {selected && <AnesthesiaDetailModal item={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}

function AnesthesiaDetailModal({ item, onClose }: { item: AnesthesiaType; onClose: () => void }) {
  const [zoom, setZoom] = useState<{ src: string; alt: string } | null>(null);
  return (
    <DetailModal onClose={onClose}>
      <div className="flex items-start gap-4 p-5 border-b border-gray-200">
        <LibraryThumb
          folder="anesthesia"
          id={item.id}
          name={item.name}
          fallbackEmoji={item.imageEmoji}
          fallbackBg={item.imageColor}
          size="modal"
          onZoom={(src, alt) => setZoom({ src, alt })}
        />
        <div className="flex-1">
          <h2 className="text-xl font-bold text-gray-900">{item.name}</h2>
          <div className="text-xs text-gray-500 capitalize">{item.category}</div>
          <p className="text-sm text-gray-600 mt-2">{item.shortDescription}</p>
        </div>
        <button onClick={onClose} className="text-gray-400 hover:text-gray-700">
          <X size={20} />
        </button>
      </div>
      <div className="p-5 space-y-4 text-sm">
        <DetailList title="Indications" color="emerald" items={item.indications} />
        <DetailList title="Contraindications" color="rose" items={item.contraindications} />
        <DetailList title="Components" color="blue" items={item.components} ordered />
        <DetailList title="Advantages" color="emerald" items={item.advantages} />
        <DetailList title="Disadvantages" color="amber" items={item.disadvantages} />
      </div>
      {zoom && <Lightbox src={zoom.src} alt={zoom.alt} onClose={() => setZoom(null)} />}
    </DetailModal>
  );
}

// Generic thumbnail used for airway / anaesthesia cards.  Tries the local
// Images folder first; falls back to a coloured tile with the emoji marker.
// Pass `onZoom` to make the thumbnail clickable — opens an in-page lightbox.
function LibraryThumb({
  folder,
  id,
  name,
  fallbackEmoji,
  fallbackBg,
  size,
  onZoom,
}: {
  folder: 'airway' | 'anesthesia';
  id: string;
  name: string;
  fallbackEmoji: string;
  fallbackBg: string;
  size: 'card' | 'modal';
  onZoom?: (url: string, alt: string) => void;
}) {
  const localUrl = findLibraryImage(folder, id, name);
  const [errored, setErrored] = useState(false);
  const dim = size === 'card' ? 56 : 64;
  const clickable = !!localUrl && !errored && !!onZoom;

  if (!localUrl || errored) {
    return (
      <div
        className={`flex items-center justify-center rounded-lg ${fallbackBg}`}
        style={{ width: dim, height: dim, fontSize: dim * 0.55 }}
      >
        {fallbackEmoji}
      </div>
    );
  }

  return (
    <div
      className={`rounded-lg overflow-hidden bg-gray-100 relative group ${
        clickable ? 'cursor-zoom-in' : ''
      }`}
      style={{ width: dim, height: dim }}
      onClick={clickable ? () => onZoom!(localUrl, name) : undefined}
      title={clickable ? 'Click to enlarge' : undefined}
    >
      <img
        src={localUrl}
        alt={name}
        loading="lazy"
        onError={() => setErrored(true)}
        className="w-full h-full object-cover"
      />
      {clickable && (
        <span
          className="absolute bottom-1 right-1 bg-black/60 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity"
          aria-hidden
        >
          <ZoomIn size={11} />
        </span>
      )}
    </div>
  );
}

// In-page image lightbox.  Renders above all other UI.  Click outside, press
// ESC, or click the close button to dismiss.
function Lightbox({
  src,
  alt,
  onClose,
}: {
  src: string;
  alt: string;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    // Prevent the page from scrolling while the lightbox is open.
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/85 flex items-center justify-center p-4 cursor-zoom-out"
      onClick={onClose}
    >
      <button
        onClick={onClose}
        className="absolute top-3 right-3 text-white/80 hover:text-white bg-black/40 hover:bg-black/60 rounded-full p-2 transition-colors"
        aria-label="Close"
      >
        <X size={20} />
      </button>
      <div
        className="max-w-[95vw] max-h-[90vh] flex flex-col items-center"
        onClick={(e) => e.stopPropagation()}
      >
        <img
          src={src}
          alt={alt}
          className="max-w-[95vw] max-h-[80vh] object-contain rounded shadow-2xl bg-white"
        />
        <div className="mt-3 text-white/90 text-sm font-medium">{alt}</div>
        <div className="text-white/50 text-xs mt-0.5">
          Click anywhere or press Esc to close
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// shared modal wrapper + bullet block
// ─────────────────────────────────────────────────────────────────────────────

function DetailModal({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-xl max-w-3xl w-full max-h-[85vh] overflow-y-auto shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}

const COLOR_CLASSES: Record<string, string> = {
  emerald: 'text-emerald-700 bg-emerald-50 border-emerald-200',
  rose: 'text-rose-700 bg-rose-50 border-rose-200',
  blue: 'text-blue-700 bg-blue-50 border-blue-200',
  amber: 'text-amber-700 bg-amber-50 border-amber-200',
};

function DetailList({
  title,
  items,
  color,
  ordered = false,
}: {
  title: string;
  items: string[];
  color: keyof typeof COLOR_CLASSES | string;
  ordered?: boolean;
}) {
  if (!items.length) return null;
  const cls = COLOR_CLASSES[color] ?? COLOR_CLASSES.blue;
  const ListTag = ordered ? 'ol' : 'ul';
  return (
    <div className={`rounded-lg border p-3 ${cls}`}>
      <h3 className="text-xs font-bold uppercase tracking-wider mb-2">{title}</h3>
      <ListTag className={`text-sm space-y-1 ${ordered ? 'list-decimal pl-5' : 'list-disc pl-5'}`}>
        {items.map((it, i) => (
          <li key={i}>{it}</li>
        ))}
      </ListTag>
    </div>
  );
}
