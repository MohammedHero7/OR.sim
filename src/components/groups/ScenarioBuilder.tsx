import React, { useState } from 'react';
import { X } from 'lucide-react';
import { CustomScenario, PatientInfo, SuccessCriterion, ScenarioCategory, ScriptedEvent } from '../../types';
import { saveCustomScenario } from '../../lib/customScenarios';
import EventEditorModal from './EventEditorModal';
import ScenarioBuilderTimeline from './ScenarioBuilderTimeline';
import ScenarioBuilderList from './ScenarioBuilderList';

interface ScenarioBuilderProps {
  groupId: string;
  userId: string;
  onSave: (scenario: CustomScenario) => void;
  onClose: () => void;
}

export default function ScenarioBuilder({ groupId, userId, onSave, onClose }: ScenarioBuilderProps) {
  const [mode, setMode] = useState<'timeline' | 'list'>('timeline');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [difficulty, setDifficulty] = useState<'beginner' | 'intermediate' | 'advanced'>('beginner');
  const [category, setCategory] = useState<ScenarioCategory>('routine');
  const [patientInfo, setPatientInfo] = useState<PatientInfo>({
    name: 'Patient',
    age: 50,
    weight: 70,
    height: 170,
    asa: 2,
    allergies: [],
    procedure: 'General Surgery',
  });
  const [events, setEvents] = useState<ScriptedEvent[]>([]);
  const [successCriteria, setSuccessCriteria] = useState<SuccessCriterion>({
    type: 'all_of',
    children: [],
  });
  const [editingEvent, setEditingEvent] = useState<ScriptedEvent | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!name.trim()) {
      alert('Please enter a scenario name');
      return;
    }

    setSaving(true);
    try {
      const scenario: CustomScenario = {
        id: crypto.randomUUID(),
        name,
        description,
        difficulty,
        category,
        initialState: {},
        scriptedEvents: events,
        successCriteria,
        hints: [],
        patientInfo,
        createdBy: userId,
        groupId,
      };

      await saveCustomScenario(scenario);
      onSave(scenario);
      onClose();
    } catch (error) {
      console.error('Failed to save scenario:', error);
      alert('Failed to save scenario');
    } finally {
      setSaving(false);
    }
  };

  const handleAddEvent = () => {
    const newEvent: ScriptedEvent = {
      id: crypto.randomUUID(),
      type: 'medication',
      atSeconds: 0,
      medId: '',
      dose: 0,
      speed: 'slow',
    } as any;
    setEditingEvent(newEvent);
  };

  const handleSaveEvent = (event: ScriptedEvent) => {
    const idx = events.findIndex((e) => e.id === event.id);
    if (idx >= 0) {
      setEvents([...events.slice(0, idx), event, ...events.slice(idx + 1)]);
    } else {
      setEvents([...events, event]);
    }
    setEditingEvent(null);
  };

  const handleDeleteEvent = (id: string) => {
    setEvents(events.filter((e) => e.id !== id));
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg max-w-5xl w-full h-[90vh] flex flex-col shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 flex-shrink-0">
          <h2 className="text-xl font-bold">Build Custom Scenario</h2>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700">
            <X size={24} />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-hidden flex gap-6 p-6">
          {/* Left Column — Form */}
          <div className="w-64 overflow-y-auto space-y-4 flex-shrink-0 border-r border-gray-200 pr-4">
            {/* Name */}
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">Scenario Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                placeholder="e.g., Propofol Hypotension"
              />
            </div>

            {/* Description */}
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">Description</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm h-20 resize-none"
                placeholder="Brief description of the scenario"
              />
            </div>

            {/* Difficulty */}
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">Difficulty</label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as any)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
              >
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
            </div>

            {/* Category */}
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as any)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
              >
                <option value="routine">Routine Procedures</option>
                <option value="airway">Airway / Respiratory</option>
                <option value="cardiovascular">Cardiovascular</option>
                <option value="metabolic">Metabolic / Neuro</option>
                <option value="neuro">Neurological</option>
              </select>
            </div>

            {/* Patient Info */}
            <div className="border-t border-gray-200 pt-4">
              <h4 className="text-sm font-semibold text-gray-700 mb-2">Patient Info</h4>
              <div className="space-y-2 text-sm">
                <input
                  type="text"
                  value={patientInfo.name}
                  onChange={(e) => setPatientInfo({ ...patientInfo, name: e.target.value })}
                  className="w-full px-2 py-1 border border-gray-300 rounded text-xs"
                  placeholder="Name"
                />
                <input
                  type="number"
                  value={patientInfo.age}
                  onChange={(e) => setPatientInfo({ ...patientInfo, age: parseInt(e.target.value) || 0 })}
                  className="w-full px-2 py-1 border border-gray-300 rounded text-xs"
                  placeholder="Age"
                />
                <input
                  type="number"
                  value={patientInfo.weight}
                  onChange={(e) => setPatientInfo({ ...patientInfo, weight: parseFloat(e.target.value) || 0 })}
                  className="w-full px-2 py-1 border border-gray-300 rounded text-xs"
                  placeholder="Weight (kg)"
                />
                <select
                  value={patientInfo.asa}
                  onChange={(e) => setPatientInfo({ ...patientInfo, asa: parseInt(e.target.value) as any })}
                  className="w-full px-2 py-1 border border-gray-300 rounded text-xs"
                >
                  <option value={1}>ASA 1</option>
                  <option value={2}>ASA 2</option>
                  <option value={3}>ASA 3</option>
                  <option value={4}>ASA 4</option>
                  <option value={5}>ASA 5</option>
                </select>
              </div>
            </div>
          </div>

          {/* Right Column — Events Editor */}
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* Mode Toggle */}
            <div className="flex gap-2 mb-4 flex-shrink-0">
              <button
                onClick={() => setMode('timeline')}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                  mode === 'timeline'
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                }`}
              >
                Visual Timeline
              </button>
              <button
                onClick={() => setMode('list')}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                  mode === 'list'
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                }`}
              >
                List View
              </button>
              <button
                onClick={handleAddEvent}
                className="ml-auto px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700"
              >
                + Add Event
              </button>
            </div>

            {/* Events Area */}
            <div className="flex-1 overflow-hidden border border-gray-300 rounded-lg bg-gray-50">
              {mode === 'timeline' ? (
                <ScenarioBuilderTimeline
                  events={events}
                  onEditEvent={setEditingEvent}
                  onDeleteEvent={handleDeleteEvent}
                />
              ) : (
                <ScenarioBuilderList
                  events={events}
                  onEditEvent={setEditingEvent}
                  onDeleteEvent={handleDeleteEvent}
                  onUpdateEvent={handleSaveEvent}
                />
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex gap-3 px-6 py-4 border-t border-gray-200 flex-shrink-0 bg-gray-50">
          <button
            onClick={onClose}
            className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 font-medium"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Scenario'}
          </button>
        </div>
      </div>

      {/* Event Editor Modal */}
      {editingEvent && (
        <EventEditorModal
          event={editingEvent}
          onSave={handleSaveEvent}
          onClose={() => setEditingEvent(null)}
        />
      )}
    </div>
  );
}
