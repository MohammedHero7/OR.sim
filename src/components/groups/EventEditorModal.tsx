import { useState } from 'react';
import { X } from 'lucide-react';
import { ScriptedEvent, ScriptedMedicationEvent, ScriptedAirwayEvent, ScriptedTriggerEvent, ScriptedTimedStateChange } from '../../types';
import { MEDICATIONS } from '../../data/pharmacology';

interface EventEditorModalProps {
  event: ScriptedEvent | null;
  onSave: (event: ScriptedEvent) => void;
  onClose: () => void;
}

export default function EventEditorModal({ event, onSave, onClose }: EventEditorModalProps) {
  const [type, setType] = useState<ScriptedEvent['type']>(event?.type || 'medication');
  const [atSeconds, setAtSeconds] = useState(event?.atSeconds || 0);

  if (!event) return null;

  const handleSave = () => {
    // If the type was changed, replace the shape with a fresh default of the
    // new kind so we never produce a malformed discriminated-union value
    // (e.g. medication event still carrying medId after switching to airway).
    let updated: ScriptedEvent;
    if (type === event.type) {
      updated = { ...event, atSeconds } as ScriptedEvent;
    } else {
      const base = { id: event.id, atSeconds };
      switch (type) {
        case 'medication':
          updated = { ...base, type, medId: '', dose: 0, speed: 'slow' } as ScriptedMedicationEvent;
          break;
        case 'airway':
          updated = { ...base, type, action: '' } as ScriptedAirwayEvent;
          break;
        case 'trigger':
          updated = { ...base, type, conditionVital: 'spo2', conditionOperator: '<', conditionValue: 0, oneShot: true, statePatch: {} } as ScriptedTriggerEvent;
          break;
        case 'timed_state_change':
          updated = { ...base, type, statePatch: {} } as ScriptedTimedStateChange;
          break;
      }
    }
    onSave(updated);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg max-w-lg w-full mx-4 shadow-2xl max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 sticky top-0 bg-white">
          <h2 className="text-lg font-bold">Edit Event</h2>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700">
            <X size={20} />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4">
          {/* Type */}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">Type</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as ScriptedEvent['type'])}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
            >
              <option value="medication">Medication</option>
              <option value="airway">Airway Action</option>
              <option value="trigger">Trigger (Conditional)</option>
              <option value="timed_state_change">Timed State Change</option>
            </select>
          </div>

          {/* Time */}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">Time (seconds)</label>
            <input
              type="number"
              min="0"
              value={atSeconds}
              onChange={(e) => setAtSeconds(Math.max(0, parseInt(e.target.value) || 0))}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
            />
          </div>

          {/* Medication Tab */}
          {type === 'medication' && (
            <MedicationEditor event={event as ScriptedMedicationEvent} onUpdate={onSave} />
          )}

          {/* Airway Tab */}
          {type === 'airway' && (
            <AirwayEditor event={event as ScriptedAirwayEvent} onUpdate={onSave} />
          )}

          {/* Trigger Tab */}
          {type === 'trigger' && (
            <TriggerEditor event={event as ScriptedTriggerEvent} onUpdate={onSave} />
          )}

          {/* Timed State Change Tab */}
          {type === 'timed_state_change' && (
            <TimedStateChangeEditor event={event as ScriptedTimedStateChange} onUpdate={onSave} />
          )}
        </div>

        {/* Actions */}
        <div className="px-6 py-4 border-t border-gray-200 flex gap-3 sticky bottom-0 bg-gray-50">
          <button
            onClick={onClose}
            className="flex-1 px-4 py-2 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-100 font-medium"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium"
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}

function MedicationEditor({ event, onUpdate }: { event: ScriptedMedicationEvent; onUpdate: (e: ScriptedEvent) => void }) {
  return (
    <>
      <div>
        <label className="block text-sm font-semibold text-gray-700 mb-2">Drug</label>
        <select
          value={event.medId}
          onChange={(e) => onUpdate({ ...event, medId: e.target.value })}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg"
        >
          <option value="">Select drug...</option>
          {MEDICATIONS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="block text-sm font-semibold text-gray-700 mb-2">Dose</label>
        <input
          type="number"
          min="0"
          step="0.1"
          value={event.dose}
          onChange={(e) => onUpdate({ ...event, dose: parseFloat(e.target.value) || 0 })}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg"
          placeholder="e.g., 2.0"
        />
      </div>
      <div>
        <label className="block text-sm font-semibold text-gray-700 mb-2">Speed</label>
        <select
          value={event.speed}
          onChange={(e) => onUpdate({ ...event, speed: e.target.value as 'fast' | 'slow' })}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg"
        >
          <option value="slow">Slow</option>
          <option value="fast">Fast</option>
        </select>
      </div>
    </>
  );
}

function AirwayEditor({ event, onUpdate }: { event: ScriptedAirwayEvent; onUpdate: (e: ScriptedEvent) => void }) {
  return (
    <div>
      <label className="block text-sm font-semibold text-gray-700 mb-2">Action</label>
      <select
        value={event.action}
        onChange={(e) => onUpdate({ ...event, action: e.target.value })}
        className="w-full px-3 py-2 border border-gray-300 rounded-lg"
      >
        <option value="">Select action...</option>
        <option value="intubate">Intubate</option>
        <option value="mask">Mask Ventilation</option>
        <option value="lma">LMA Insertion</option>
        <option value="cricothyrotomy">Cricothyrotomy</option>
        <option value="jaw-thrust">Jaw Thrust</option>
        <option value="suction">Suction</option>
      </select>
    </div>
  );
}

function TriggerEditor({ event, onUpdate }: { event: ScriptedTriggerEvent; onUpdate: (e: ScriptedEvent) => void }) {
  return (
    <>
      <div className="grid grid-cols-3 gap-3">
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-2">Vital</label>
          <select
            value={event.conditionVital}
            onChange={(e) => onUpdate({ ...event, conditionVital: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
          >
            <option value="spo2">SpO2</option>
            <option value="hr">HR</option>
            <option value="bpSys">BP Sys</option>
            <option value="etco2">EtCO2</option>
            <option value="temp">Temp</option>
            <option value="bis">BIS</option>
          </select>
        </div>
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-2">Op</label>
          <select
            value={event.conditionOperator}
            onChange={(e) => onUpdate({ ...event, conditionOperator: e.target.value as any })}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
          >
            <option value="<">&lt;</option>
            <option value="<=">&lt;=</option>
            <option value=">">&gt;</option>
            <option value=">=">&gt;=</option>
            <option value="==">==</option>
          </select>
        </div>
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-2">Value</label>
          <input
            type="number"
            value={typeof event.conditionValue === 'boolean' ? (event.conditionValue ? 1 : 0) : event.conditionValue}
            onChange={(e) => onUpdate({ ...event, conditionValue: isNaN(parseFloat(e.target.value)) ? 0 : parseFloat(e.target.value) })}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
          />
        </div>
      </div>
      <div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={event.oneShot}
            onChange={(e) => onUpdate({ ...event, oneShot: e.target.checked })}
            className="rounded"
          />
          <span className="font-medium text-gray-700">One-shot (fires only once)</span>
        </label>
      </div>
    </>
  );
}

function TimedStateChangeEditor({ event, onUpdate }: { event: ScriptedTimedStateChange; onUpdate: (e: ScriptedEvent) => void }) {
  return (
    <div>
      <label className="block text-sm font-semibold text-gray-700 mb-2">Label (optional)</label>
      <input
        type="text"
        value={event.label || ''}
        onChange={(e) => onUpdate({ ...event, label: e.target.value })}
        className="w-full px-3 py-2 border border-gray-300 rounded-lg"
        placeholder="e.g., Drop BP"
      />
      <p className="text-xs text-gray-500 mt-2">State patches are configured in the scenario builder</p>
    </div>
  );
}
