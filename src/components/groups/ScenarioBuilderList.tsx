import React, { useState } from 'react';
import { Trash2, GripVertical } from 'lucide-react';
import { ScriptedEvent } from '../../types';

interface ScenarioBuilderListProps {
  events: ScriptedEvent[];
  onEditEvent: (event: ScriptedEvent) => void;
  onDeleteEvent: (id: string) => void;
  onUpdateEvent: (event: ScriptedEvent) => void;
}

export default function ScenarioBuilderList({
  events,
  onEditEvent,
  onDeleteEvent,
  onUpdateEvent,
}: ScenarioBuilderListProps) {
  const [draggedId, setDraggedId] = useState<string | null>(null);

  const getEventBadgeColor = (type: ScriptedEvent['type']): string => {
    switch (type) {
      case 'medication':
        return 'bg-blue-100 text-blue-800';
      case 'airway':
        return 'bg-green-100 text-green-800';
      case 'trigger':
        return 'bg-purple-100 text-purple-800';
      case 'timed_state_change':
        return 'bg-amber-100 text-amber-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const getEventSummary = (evt: ScriptedEvent): string => {
    switch (evt.type) {
      case 'medication':
        return `${(evt as any).dose}mg ${(evt as any).speed === 'fast' ? '(fast)' : '(slow)'}`;
      case 'airway':
        return `${(evt as any).action}`;
      case 'trigger':
        return `If ${(evt as any).conditionVital} ${(evt as any).conditionOperator} ${(evt as any).conditionValue}`;
      case 'timed_state_change':
        return `${(evt as any).label || 'State change'}`;
      default:
        return '';
    }
  };

  const handleDragStart = (e: React.DragEvent, eventId: string) => {
    e.dataTransfer!.effectAllowed = 'move';
    setDraggedId(eventId);
  };

  const handleDragEnd = () => {
    setDraggedId(null);
  };

  const handleDragOver = (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    e.dataTransfer!.dropEffect = 'move';
  };

  const handleDrop = (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    if (!draggedId || draggedId === targetId) {
      setDraggedId(null);
      return;
    }

    const draggedIdx = events.findIndex((evt) => evt.id === draggedId);
    const targetIdx = events.findIndex((evt) => evt.id === targetId);

    if (draggedIdx >= 0 && targetIdx >= 0) {
      const draggedEvent = events[draggedIdx];
      const targetEvent = events[targetIdx];

      const newAtSeconds = targetEvent.atSeconds;
      const updatedEvent = { ...draggedEvent, atSeconds: newAtSeconds };

      onUpdateEvent(updatedEvent);
    }

    setDraggedId(null);
  };

  const handleTimeChange = (eventId: string, newTime: number) => {
    const event = events.find((evt) => evt.id === eventId);
    if (event) {
      onUpdateEvent({ ...event, atSeconds: Math.max(0, newTime) });
    }
  };

  const sorted = [...events].sort((a, b) => a.atSeconds - b.atSeconds);

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="flex-shrink-0 px-4 py-3 border-b border-gray-300 bg-white">
        <div className="grid grid-cols-12 gap-2 text-xs font-semibold text-gray-600 uppercase">
          <div className="col-span-1"></div>
          <div className="col-span-2">Time (s)</div>
          <div className="col-span-2">Type</div>
          <div className="col-span-5">Details</div>
          <div className="col-span-2">Actions</div>
        </div>
      </div>

      {/* Events List */}
      <div className="flex-1 overflow-y-auto">
        {sorted.length === 0 ? (
          <div className="flex items-center justify-center h-full text-gray-500">
            <p className="text-sm">No events. Click "Add Event" to create one.</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-200">
            {sorted.map((evt, idx) => (
              <div
                key={evt.id}
                draggable
                onDragStart={(e) => handleDragStart(e, evt.id)}
                onDragEnd={handleDragEnd}
                onDragOver={(e) => handleDragOver(e, evt.id)}
                onDrop={(e) => handleDrop(e, evt.id)}
                className={`grid grid-cols-12 gap-2 px-4 py-3 items-center bg-white hover:bg-gray-50 transition-colors ${
                  draggedId === evt.id ? 'opacity-50' : ''
                }`}
              >
                {/* Drag Handle */}
                <div className="col-span-1 flex justify-center cursor-grab active:cursor-grabbing">
                  <GripVertical size={16} className="text-gray-400" />
                </div>

                {/* Time Input */}
                <div className="col-span-2">
                  <input
                    type="number"
                    min="0"
                    value={evt.atSeconds}
                    onChange={(e) => handleTimeChange(evt.id, parseInt(e.target.value) || 0)}
                    className="w-full px-2 py-1 text-sm border border-gray-300 rounded"
                  />
                </div>

                {/* Type Badge */}
                <div className="col-span-2">
                  <span className={`inline-block px-2 py-1 rounded text-xs font-semibold ${getEventBadgeColor(evt.type)}`}>
                    {evt.type}
                  </span>
                </div>

                {/* Details */}
                <div className="col-span-5">
                  <p className="text-sm text-gray-700">{getEventSummary(evt)}</p>
                </div>

                {/* Actions */}
                <div className="col-span-2 flex gap-2">
                  <button
                    onClick={() => onEditEvent(evt)}
                    className="flex-1 px-2 py-1 text-xs bg-blue-100 text-blue-700 rounded hover:bg-blue-200 transition-colors"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => onDeleteEvent(evt.id)}
                    className="px-2 py-1 text-red-600 hover:bg-red-50 rounded transition-colors"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
