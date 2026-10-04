import { useEffect, useRef, useState } from 'react';
import { EVENT_TYPES, OPERATOR_SYMBOL, conditionField, formatClock, withUnit } from '../../../data/scenarioAuthoring';
import { ScriptedEvent } from '../../../types';
import { EventIcon } from './eventIcons';

const SNAP = 5; // seconds
const MARKER_PX = 26;
const ROW_PX = 30;

function niceSpan(maxT: number) {
  const need = maxT + 60;
  if (need <= 300) return 300;
  if (need <= 600) return 600;
  return Math.ceil(need / 300) * 300;
}

/** Smallest "round" interval whose labels stay at least ~52 px apart. */
function tickStep(span: number, widthPx: number) {
  const steps = [30, 60, 120, 300, 600, 900, 1800, 3600];
  const minPx = 52;
  return steps.find((s) => widthPx <= 0 || (s / span) * widthPx >= minPx) ?? steps[steps.length - 1];
}

/** Greedy row packing so markers at similar times don't sit on each other. */
function packRows(times: number[], span: number, widthPx: number, maxRows = 3): number[] {
  const minGap = widthPx > 0 ? (MARKER_PX + 4) / widthPx : 0.04;
  const last: number[] = [];
  return times.map((t) => {
    const x = t / span;
    let row = last.findIndex((l) => x - l >= minGap);
    if (row === -1) row = Math.min(last.length, maxRows - 1);
    last[row] = x;
    return row;
  });
}

/** Horizontal timeline. Drag markers (or use ←/→, Shift for 30 s) to retime;
 *  click empty track to move the insertion cursor. */
export default function EventTrack({ events, selectedId, cursor, onSelect, onMove, onCursor }: {
  events: ScriptedEvent[];
  selectedId: string | null;
  cursor: number;
  onSelect: (id: string) => void;
  onMove: (id: string, atSeconds: number) => void;
  onCursor: (atSeconds: number) => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [drag, setDrag] = useState<{ id: string; span: number } | null>(null);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Rows are packed in time order, but markers render in insertion order so a
  // marker's DOM node never moves while it is being dragged.
  const sorted = [...events].sort((a, b) => a.atSeconds - b.atSeconds);
  const scheduled = events.filter((e) => e.type !== 'trigger');
  const triggers = events.filter((e) => e.type === 'trigger');
  // Freeze the scale while dragging so the track doesn't rescale under the pointer.
  const span = drag?.span ?? niceSpan(Math.max(cursor, ...events.map((e) => e.atSeconds), 0));
  const sortedScheduled = sorted.filter((e) => e.type !== 'trigger');
  const packed = packRows(sortedScheduled.map((e) => e.atSeconds), span, width);
  const rowById = new Map(sortedScheduled.map((e, i) => [e.id, packed[i]]));
  const trigRows = triggers.map((_, i) => i % 3);
  const schedHeight = Math.max(1, ...packed.map((r) => r + 1)) * ROW_PX + 10;
  const trigHeight = Math.max(1, Math.min(3, triggers.length)) * ROW_PX + 10;
  const step = tickStep(span, width);
  const ticks = Array.from({ length: Math.floor(span / step) + 1 }, (_, i) => i * step);
  const pct = (t: number) => `${(Math.min(t, span) / span) * 100}%`;

  const toTime = (clientX: number) => {
    const r = trackRef.current?.getBoundingClientRect();
    if (!r || r.width === 0) return 0;
    const ratio = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
    return Math.round((ratio * span) / SNAP) * SNAP;
  };

  // Track the drag on window so it survives re-renders and leaving the marker.
  const onMoveRef = useRef(onMove);
  onMoveRef.current = onMove;
  useEffect(() => {
    if (!drag) return;
    const move = (e: PointerEvent) => {
      const r = trackRef.current?.getBoundingClientRect();
      if (!r || r.width === 0) return;
      const ratio = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      onMoveRef.current(drag.id, Math.round((ratio * drag.span) / SNAP) * SNAP);
    };
    const end = () => setDrag(null);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
  }, [drag]);

  const marker = (evt: ScriptedEvent, row: number) => {
    const meta = EVENT_TYPES[evt.type];
    const selected = evt.id === selectedId;
    return (
      <button
        key={evt.id}
        type="button"
        aria-label={`${meta.label} at ${formatClock(evt.atSeconds)}`}
        title={`${meta.label} · ${formatClock(evt.atSeconds)} — drag to retime`}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          setDrag({ id: evt.id, span });
          onSelect(evt.id);
        }}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
          e.preventDefault();
          const d = (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 30 : SNAP);
          onMove(evt.id, Math.max(0, evt.atSeconds + d));
        }}
        className="or-focus absolute z-10 flex -translate-x-1/2 touch-none items-center justify-center rounded-md border transition-shadow"
        style={{
          left: pct(evt.atSeconds),
          top: row * ROW_PX + 6,
          width: MARKER_PX,
          height: MARKER_PX - 2,
          borderColor: meta.color,
          background: selected ? meta.color : `${meta.color}22`,
          color: selected ? '#06140D' : meta.color,
          boxShadow: selected ? `0 0 0 3px ${meta.color}33, 0 0 12px ${meta.color}66` : undefined,
          cursor: drag?.id === evt.id ? 'grabbing' : 'grab',
        }}
      >
        <EventIcon type={evt.type} size={13} />
        {selected && (
          <span
            className="pointer-events-none absolute -top-[18px] left-1/2 -translate-x-1/2 whitespace-nowrap rounded px-1 font-mono text-[10px] font-semibold"
            style={{ background: meta.color, color: '#06140D' }}
          >
            {formatClock(evt.atSeconds)}
          </span>
        )}
      </button>
    );
  };

  return (
    <div className="select-none rounded-lg border border-[rgba(148,196,189,0.14)] bg-[#0B1515]">
      <div className="flex">
        {/* Lane labels */}
        <div className="w-16 flex-shrink-0 border-r sm:w-[88px] border-[rgba(148,196,189,0.1)] font-mono text-[10px] uppercase tracking-[0.14em] text-[#5E7A77]">
          <div className="h-8 border-b border-[rgba(148,196,189,0.1)]" />
          <div className="flex items-center px-2 sm:px-3" style={{ height: schedHeight }}>Timed</div>
          <div className="flex items-center border-t border-[rgba(148,196,189,0.1)] px-2 sm:px-3" style={{ height: trigHeight }}>Triggers</div>
        </div>

        <div className="min-w-0 flex-1 px-3 sm:px-4">
          <div ref={trackRef} className="relative">
            {/* Ruler */}
            <div className="relative h-8 border-b border-[rgba(148,196,189,0.1)]">
              {ticks.map((t, i) => (
                <span
                  key={t}
                  className="absolute bottom-1.5 font-mono text-[10px] tabular-nums text-[#5E7A77]"
                  style={{ left: pct(t), transform: i === 0 ? 'none' : i === ticks.length - 1 ? 'translateX(-100%)' : 'translateX(-50%)' }}
                >
                  {formatClock(t)}
                </span>
              ))}
            </div>

            {/* Grid */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 top-8">
              {ticks.map((t) => (
                <span key={t} className="absolute bottom-0 top-0 w-px bg-[rgba(148,196,189,0.07)]" style={{ left: pct(t) }} />
              ))}
            </div>

            {/* Insertion cursor */}
            <div className="pointer-events-none absolute bottom-0 top-0 z-0" style={{ left: pct(cursor) }}>
              <span className="absolute bottom-0 top-8 w-px border-l border-dashed border-[rgba(47,224,138,0.6)]" />
              <span className="absolute top-1 -translate-x-1/2 rounded-sm bg-[rgba(47,224,138,0.15)] px-1 font-mono text-[9px] text-[#2FE08A]">
                ▾
              </span>
            </div>

            {/* Timed lane */}
            <div
              className="relative cursor-crosshair"
              style={{ height: schedHeight }}
              onClick={(e) => onCursor(toTime(e.clientX))}
            >
              {scheduled.map((evt) => marker(evt, rowById.get(evt.id) ?? 0))}
            </div>

            {/* Trigger lane */}
            <div
              className="relative cursor-crosshair border-t border-[rgba(148,196,189,0.1)]"
              style={{ height: trigHeight }}
              onClick={(e) => onCursor(toTime(e.clientX))}
            >
              {triggers.map((evt, i) => {
                if (evt.type !== 'trigger') return null;
                const f = conditionField(evt.conditionVital);
                return (
                  <div key={evt.id}>
                    <span
                      className="pointer-events-none absolute flex items-center border-t border-dashed border-[rgba(176,140,255,0.45)] pl-5 font-mono text-[10px] text-[#B08CFF]"
                      style={{ left: pct(evt.atSeconds), right: 0, top: trigRows[i] * ROW_PX + 18 }}
                    >
                      <span className="-translate-y-[9px] truncate bg-[#0B1515] px-1">
                        {f?.label ?? evt.conditionVital} {OPERATOR_SYMBOL[evt.conditionOperator]} {withUnit(String(evt.conditionValue), f?.unit ?? '')}
                      </span>
                    </span>
                    {marker(evt, trigRows[i])}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
