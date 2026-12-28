import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Copy, Library, Plus, Trash2, Undo2, X } from 'lucide-react';
import {
  BASELINE,
  COMPLICATIONS,
  ComplicationPreset,
  EVENT_TYPES,
  Issue,
  createEvent,
  describeEvent,
  formatClock,
  pickPatchKeys,
  summarizePatch,
} from '../../../data/scenarioAuthoring';
import { CATEGORY_LABELS, CATEGORY_ORDER, CHANNELS } from '../../../data/scenarioMeta';
import { ScriptedEvent, ScriptedEventType } from '../../../types';
import EventEditor from './EventEditor';
import EventTrack from './EventTrack';
import { ClockInput, StepHeader } from './fields';
import { EventIcon } from './eventIcons';
import { btnSecondary, iconBtn } from './theme';
import { StepProps } from './types';

const ADD_ORDER: ScriptedEventType[] = ['medication', 'airway', 'timed_state_change', 'trigger'];

export default function TimelineStep({ draft, setDraft, issues, selectedId, onSelect }: StepProps & {
  issues: Issue[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}) {
  const events = draft.scriptedEvents;
  const sorted = useMemo(() => [...events].sort((a, b) => a.atSeconds - b.atSeconds), [events]);
  const selected = events.find((e) => e.id === selectedId) ?? null;
  const [cursor, setCursor] = useState(() => (events.length ? Math.max(...events.map((e) => e.atSeconds)) + 30 : 30));
  const [showLibrary, setShowLibrary] = useState(false);
  const [undo, setUndo] = useState<ScriptedEvent | null>(null);

  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 6000);
    return () => clearTimeout(t);
  }, [undo]);

  const errorsById = useMemo(() => {
    const m = new Map<string, string>();
    for (const i of issues) {
      if (!i.eventId || i.level !== 'error' || m.has(i.eventId)) continue;
      const msg = i.message.replace(/^[^:]+:\s*/, '');
      m.set(i.eventId, msg.charAt(0).toUpperCase() + msg.slice(1));
    }
    return m;
  }, [issues]);

  const start = { ...BASELINE, ...draft.initialState };

  const insert = (evt: ScriptedEvent) => {
    setDraft((d) => ({ ...d, scriptedEvents: [...d.scriptedEvents, evt] }));
    onSelect(evt.id);
  };
  const update = (evt: ScriptedEvent) =>
    setDraft((d) => ({ ...d, scriptedEvents: d.scriptedEvents.map((e) => (e.id === evt.id ? evt : e)) }));
  const move = (id: string, atSeconds: number) =>
    setDraft((d) => ({ ...d, scriptedEvents: d.scriptedEvents.map((e) => (e.id === id ? { ...e, atSeconds } : e)) }));
  const remove = (evt: ScriptedEvent) => {
    setDraft((d) => ({ ...d, scriptedEvents: d.scriptedEvents.filter((e) => e.id !== evt.id) }));
    if (selectedId === evt.id) onSelect(null);
    setUndo(evt);
  };
  const duplicate = (evt: ScriptedEvent) =>
    insert({ ...structuredClone(evt), id: crypto.randomUUID(), atSeconds: evt.atSeconds + 15 });
  const addPreset = (p: ComplicationPreset) => {
    insert({ id: crypto.randomUUID(), type: 'timed_state_change', atSeconds: cursor, label: p.label, statePatch: pickPatchKeys(p.patch) });
    setShowLibrary(false);
  };

  return (
    <>
      <StepHeader
        eyebrow="Step 4 · Timeline"
        title="How does the case unfold?"
        description="Schedule what happens and when. Timed events fire at a set moment; triggers react to the trainee — e.g. when SpO₂ falls below 85%, the patient becomes bradycardic."
      />

      {/* Toolbar */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {ADD_ORDER.map((type) => {
          const meta = EVENT_TYPES[type];
          return (
            <button
              key={type}
              type="button"
              onClick={() => insert(createEvent(type, cursor))}
              className="or-focus inline-flex items-center gap-2 rounded-md border border-line bg-surface px-3 py-2 text-xs font-medium text-ink-2 transition-colors hover:border-line-strong hover:text-ink"
            >
              <span style={{ color: meta.color }}>
                <EventIcon type={type} size={13} />
              </span>
              {meta.label}
            </button>
          );
        })}
        <button
          type="button"
          aria-expanded={showLibrary}
          onClick={() => setShowLibrary((v) => !v)}
          className={`or-focus inline-flex items-center gap-2 rounded-md border px-3 py-2 text-xs font-medium transition-colors ${
            showLibrary
              ? 'border-warn bg-warn-soft text-warn'
              : 'border-warn/40 text-warn hover:bg-warn-soft'
          }`}
        >
          <Library size={13} /> Complication library
        </button>
        <div className="ml-auto flex items-center gap-2 text-xs text-ink-3">
          <span className="hidden sm:inline">Add at</span>
          <ClockInput ariaLabel="Insert time for new events" value={cursor} onChange={setCursor} />
        </div>
      </div>

      {showLibrary && (
        <div className="mb-4 rounded-lg border border-warn/40 bg-surface p-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold text-ink">Complication library</div>
              <div className="text-xs text-ink-3">Adds a physiology change at {formatClock(cursor)} — tune the numbers afterwards.</div>
            </div>
            <button type="button" className={iconBtn} onClick={() => setShowLibrary(false)} aria-label="Close library">
              <X size={14} />
            </button>
          </div>
          <div className="space-y-3">
            {CATEGORY_ORDER.filter((c) => COMPLICATIONS.some((p) => p.category === c)).map((cat) => (
              <div key={cat}>
                <div className="mb-1.5 text-[11px] uppercase tracking-wide" style={{ color: CHANNELS[cat].color }}>
                  {CATEGORY_LABELS[cat]}
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                  {COMPLICATIONS.filter((p) => p.category === cat).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => addPreset(p)}
                      title={summarizePatch(p.patch, 10)}
                      className="or-focus rounded-md border border-line px-3 py-2 text-left transition-colors hover:border-warn hover:bg-sunken"
                    >
                      <div className="text-sm text-ink">{p.label}</div>
                      <div className="text-[11px] text-ink-3">{p.description}</div>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <EventTrack events={events} selectedId={selectedId} cursor={cursor} onSelect={onSelect} onMove={move} onCursor={setCursor} />
      <p className="mt-2 text-[11px] text-ink-3">
        Drag markers to retime (snaps to 5 s) · ←/→ nudge the focused marker · click the track to set where new events go
      </p>

      {undo && (
        <div className="mt-3 flex items-center justify-between gap-3 rounded-md border border-line bg-sunken px-3 py-2 text-xs text-ink-2" role="status">
          <span>
            Deleted {EVENT_TYPES[undo.type].noun} at {formatClock(undo.atSeconds)}
          </span>
          <button
            type="button"
            className="or-focus inline-flex items-center gap-1 font-semibold text-accent hover:text-accent-dark"
            onClick={() => {
              insert(undo);
              setUndo(null);
            }}
          >
            <Undo2 size={12} /> Undo
          </button>
        </div>
      )}

      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        {/* Event list */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-ink">Events</h3>
            <span className="tabular-nums text-[11px] text-ink-3">{events.length} TOTAL</span>
          </div>
          {sorted.length === 0 ? (
            <div className="rounded-lg border border-dashed border-line px-5 py-8 text-center">
              <p className="text-sm text-ink-2">No events yet</p>
              <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-ink-3">
                Start with the complication library, or add a drug, procedure, physiology change or trigger from the toolbar.
              </p>
              <button type="button" className={`${btnSecondary} mt-4`} onClick={() => setShowLibrary(true)}>
                <Library size={13} /> Browse complications
              </button>
            </div>
          ) : (
            <ul className="space-y-1.5">
              {sorted.map((evt) => {
                const meta = EVENT_TYPES[evt.type];
                const { title, detail } = describeEvent(evt);
                const active = evt.id === selectedId;
                const err = errorsById.get(evt.id);
                return (
                  <li key={evt.id}>
                    <div
                      className={`group flex items-center gap-3 rounded-md border px-2.5 py-2 transition-colors ${
                        active ? 'border-line-strong bg-sunken' : 'border-line bg-surface hover:bg-sunken'
                      }`}
                      style={{ boxShadow: active ? `inset 3px 0 0 ${meta.color}` : undefined }}
                    >
                      <button type="button" onClick={() => onSelect(evt.id)} className="or-focus flex min-w-0 flex-1 items-center gap-3 text-left">
                        <span className="w-10 flex-shrink-0 tabular-nums text-xs text-ink-2">{formatClock(evt.atSeconds)}</span>
                        <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded" style={{ background: `${meta.color}1F`, color: meta.color }}>
                          <EventIcon type={evt.type} size={13} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm text-ink">{title}</span>
                          <span className="block truncate text-[11px] text-ink-3">{detail}</span>
                        </span>
                        {err && <AlertCircle size={14} className="flex-shrink-0 text-danger" aria-label={err} />}
                      </button>
                      <div className={`flex gap-0.5 ${active ? '' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'}`}>
                        <button type="button" className={iconBtn} onClick={() => duplicate(evt)} aria-label="Duplicate event" title="Duplicate (+15 s)">
                          <Copy size={13} />
                        </button>
                        <button type="button" className={`${iconBtn} hover:!text-danger`} onClick={() => remove(evt)} aria-label="Delete event" title="Delete">
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Editor */}
        <div>
          {selected ? (
            <EventEditor
              key={selected.id}
              event={selected}
              onChange={update}
              onDelete={() => remove(selected)}
              onDuplicate={() => duplicate(selected)}
              reference={start}
              weightKg={draft.patientInfo.weight}
              error={errorsById.get(selected.id)}
            />
          ) : (
            <div className="flex h-full min-h-[12rem] flex-col items-center justify-center rounded-lg border border-line bg-sunken px-6 py-10 text-center">
              <Plus size={18} className="mb-2 text-ink-3" />
              <p className="text-sm text-ink-2">{events.length ? 'Select an event to edit it' : 'Add an event to start building the timeline'}</p>
              <p className="mt-1 text-xs text-ink-3">Changes apply instantly — there is nothing to confirm.</p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
