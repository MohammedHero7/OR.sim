import React, { useState, useRef } from 'react';
import { Clock, Trash2 } from 'lucide-react';
import { ScriptedEvent } from '../../types';

interface ScenarioBuilderTimelineProps {
  events: ScriptedEvent[];
  onEditEvent: (event: ScriptedEvent) => void;
  onDeleteEvent: (id: string) => void;
}

export default function ScenarioBuilderTimeline({
  events,
  onEditEvent,
  onDeleteEvent,
}: ScenarioBuilderTimelineProps) {
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const rulerRef = useRef<HTMLDivElement>(null);
  const maxTime = events.length > 0 ? Math.max(...events.map((e) => e.atSeconds)) + 60 : 120;

  const getEventColor = (type: ScriptedEvent['type']): string => {
    switch (type) {
      case 'medication':
        return 'bg-blue-500';
      case 'airway':
        return 'bg-green-500';
      case 'trigger':
        return 'bg-purple-500';
      case 'timed_state_change':
        return 'bg-amber-500';
      default:
        return 'bg-gray-500';
    }
  };

  const getEventLabel = (evt: ScriptedEvent): string => {
    switch (evt.type) {
      case 'medication':
        return `Med @ ${evt.atSeconds}s`;
      case 'airway':
        return `Airway @ ${evt.atSeconds}s`;
      case 'trigger':
        return `Trigger @ ${evt.atSeconds}s`;
      case 'timed_state_change':
        return `Change @ ${evt.atSeconds}s`;
      default:
        return `Event @ ${evt.atSeconds}s`;
    }
  };

  const handleDragStart = (e: React.DragEvent, evt: ScriptedEvent) => {
    e.dataTransfer!.effectAllowed = 'move';
    e.dataTransfer!.setData('eventId', evt.id);
    setDraggedId(evt.id);
  };

  const handleDragEnd = () => {
    setDraggedId(null);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer!.dropEffect = 'move';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (!rulerRef.current) return;

    const eventId = e.dataTransfer!.getData('eventId');
    const rect = rulerRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const newAtSeconds = Math.round((x / rect.width) * maxTime);

    const event = events.find((evt) => evt.id === eventId);
    if (event) {
      onEditEvent({ ...event, atSeconds: Math.max(0, newAtSeconds) });
    }

    setDraggedId(null);
  };

  return (
    <div className="flex flex-col h-full overflow-hidden bg-gray-50">
      {/* Timeline Ruler */}
      <div className="flex-shrink-0 px-4 py-3 border-b border-gray-300 bg-white">
        <div
          ref={rulerRef}
          className="relative h-12 bg-gradient-to-r from-blue-50 to-blue-100 rounded border border-gray-300"
          onDragOver={handleDragOver}
          onDrop={handleDrop}
        >
          {/* Ruler markers */}
          <div className="absolute inset-0 flex items-end px-2">
            {Array.from({ length: Math.ceil(maxTime / 30) + 1 }).map((_, i) => {
              const time = i * 30;
              const percent = (time / maxTime) * 100;
              return (
                <div key={i} className="flex-shrink-0" style={{ marginLeft: `${percent}%` }}>
                  <div className="text-xs font-semibold text-gray-600">{time}s</div>
                </div>
              );
            })}
          </div>

          {/* Events as draggable chips */}
          {events.map((evt) => {
            const percent = (evt.atSeconds / maxTime) * 100;
            return (
              <div
                key={evt.id}
                draggable
                onDragStart={(e) => handleDragStart(e, evt)}
                onDragEnd={handleDragEnd}
                className={`absolute top-1 h-8 rounded px-2 py-1 text-xs font-semibold text-white cursor-move transition-all ${getEventColor(
                  evt.type
                )} ${draggedId === evt.id ? 'opacity-50' : 'opacity-100 hover:shadow-lg'}`}
                style={{ left: `${percent}%`, transform: 'translateX(-50%)' }}
                onClick={() => onEditEvent(evt)}
              >
                {getEventLabel(evt)}
              </div>
            );
          })}
        </div>
      </div>

      {/* Events List */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2">
        {events.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-gray-500">
            <Clock size={32} className="mb-2 opacity-30" />
            <p className="text-sm">No events yet. Add one to get started.</p>
          </div>
        ) : (
          events
            .sort((a, b) => a.atSeconds - b.atSeconds)
            .map((evt) => (
              <div
                key={evt.id}
                className="flex items-center gap-3 p-3 bg-white rounded-lg border border-gray-200 hover:border-blue-300 hover:shadow-sm transition-all cursor-pointer"
                onClick={() => onEditEvent(evt)}
              >
                <div
                  className={`w-3 h-3 rounded-full flex-shrink-0 ${getEventColor(evt.type)}`}
                />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold text-gray-700">{getEventLabel(evt)}</div>
                  <div className="text-xs text-gray-500">
                    {evt.type === 'medication' &&
                      `${(evt as any).dose}mg ${(evt as any).speed === 'fast' ? 'fast' : 'slow'}`}
                    {evt.type === 'airway' && `Action: ${(evt as any).action}`}
                    {evt.type === 'trigger' && `If ${(evt as any).conditionVital} ${(evt as any).conditionOperator} ${(evt as any).conditionValue}`}
                    {evt.type === 'timed_state_change' && `State change: ${(evt as any).label || 'unlabeled'}`}
                  </div>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteEvent(evt.id);
                  }}
                  className="p-1 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors flex-shrink-0"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))
        )}
      </div>
    </div>
  );
}
