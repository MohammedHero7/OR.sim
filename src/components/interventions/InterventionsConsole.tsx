import React, { useState } from 'react';
import { Pill, Wind, Settings, Gauge } from 'lucide-react';
import MedicationPanel from './MedicationPanel';
import AirwayPanel from './AirwayPanel';
import VentilatorPanel from './VentilatorPanel';
import { useSim } from '../../context/SimulationContext';
import { PatientState } from '../../types';

type Tab = 'medications' | 'airway' | 'ventilator' | 'settings';

export default function InterventionsConsole() {
  const [activeTab, setActiveTab] = useState<Tab>('medications');
  const { patientState } = useSim();

  const tabs: { id: Tab; label: string; icon: React.ReactNode; subtle?: string }[] = [
    { id: 'medications', label: 'Medications', icon: <Pill size={13} /> },
    { id: 'airway', label: 'Airway & Resus', icon: <Wind size={13} /> },
    {
      id: 'ventilator',
      label: 'Ventilator / Gas',
      icon: <Gauge size={13} />,
      subtle: patientState.isIntubated ? undefined : 'intubate first',
    },
    { id: 'settings', label: 'Settings', icon: <Settings size={13} /> },
  ];

  return (
    <div className="h-full flex flex-col bg-white">
      {/* Tab bar */}
      <div className="flex border-b border-gray-200 bg-gray-50 overflow-x-auto">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-1.5 px-3 sm:px-4 py-2.5 text-xs font-semibold transition-colors border-b-2 whitespace-nowrap
              ${activeTab === tab.id
                ? 'border-blue-500 text-blue-700 bg-white'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:bg-gray-100'
              }`}
          >
            {tab.icon}
            {tab.label}
            {tab.subtle && (
              <span className="text-xs text-amber-600 font-normal italic">· {tab.subtle}</span>
            )}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-hidden">
        {activeTab === 'medications' && <MedicationPanel />}
        {activeTab === 'airway' && (
          <div className="h-full overflow-y-auto p-3">
            <AirwayPanel />
          </div>
        )}
        {activeTab === 'ventilator' && (
          <div className="h-full overflow-y-auto">
            <VentilatorPanel />
          </div>
        )}
        {activeTab === 'settings' && (
          <div className="h-full overflow-y-auto p-4">
            <PhysiologySettings />
          </div>
        )}
      </div>
    </div>
  );
}

function PhysiologySettings() {
  const { patientState, updatePatientState } = useSim();

  const fields: { key: keyof PatientState; label: string; min: number; max: number }[] = [
    { key: 'hr', label: 'Heart Rate (bpm)', min: 0, max: 220 },
    { key: 'bpSys', label: 'Systolic BP (mmHg)', min: 0, max: 220 },
    { key: 'bpDia', label: 'Diastolic BP (mmHg)', min: 0, max: 140 },
    { key: 'spo2', label: 'SpO2 (%)', min: 0, max: 100 },
    { key: 'etco2', label: 'EtCO2 (mmHg)', min: 0, max: 120 },
    { key: 'rr', label: 'Respiratory Rate', min: 0, max: 50 },
    { key: 'bis', label: 'BIS', min: 0, max: 100 },
    { key: 'temp', label: 'Temperature (°C)', min: 30, max: 43 },
    { key: 'tof', label: 'TOF (0-4)', min: 0, max: 4 },
  ];

  return (
    <div className="space-y-3">
      <p className="text-xs text-gray-500 font-medium uppercase tracking-wider">Manual Override / Instructor Controls</p>
      <div className="grid grid-cols-2 gap-3">
        {fields.map(({ key, label, min, max }) => (
          <div key={key}>
            <label className="block text-xs text-gray-600 mb-1">{label}</label>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={min}
                max={max}
                step={key === 'temp' ? 0.1 : 1}
                value={patientState[key] as number}
                onChange={(e) => updatePatientState({ [key]: parseFloat(e.target.value) })}
                className="flex-1 h-1.5 accent-blue-500"
              />
              <span className="text-xs font-mono text-gray-700 w-10 text-right">
                {typeof patientState[key] === 'number' ? (patientState[key] as number).toFixed(key === 'temp' ? 1 : 0) : String(patientState[key])}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Rhythm selector */}
      <div>
        <label className="block text-xs text-gray-600 mb-1">ECG Rhythm</label>
        <select
          value={patientState.rhythm}
          onChange={(e) => updatePatientState({ rhythm: e.target.value as PatientState['rhythm'] })}
          className="w-full text-xs border border-gray-300 rounded px-2 py-1.5 bg-white text-gray-700 focus:outline-none focus:border-blue-400"
        >
          <option value="nsr">Normal Sinus Rhythm</option>
          <option value="bradycardia">Bradycardia</option>
          <option value="tachycardia">Sinus Tachycardia</option>
          <option value="svt">SVT</option>
          <option value="vt">V-Tach</option>
          <option value="vfib">V-Fib</option>
          <option value="asystole">Asystole</option>
          <option value="peaked_t">Peaked T-waves (Hyperkalemia)</option>
          <option value="st_elevation">ST Elevation (STEMI)</option>
        </select>
      </div>

      {/* Boolean toggles */}
      <div className="grid grid-cols-2 gap-2">
        {(
          [
            { key: 'isApneic', label: 'Apneic' },
            { key: 'isIntubated', label: 'Intubated' },
            { key: 'isParalyzed', label: 'Paralyzed' },
            { key: 'isMasked', label: 'Masked' },
            { key: 'isArrested', label: 'Cardiac Arrest' },
            { key: 'fasciculations', label: 'Fasciculations' },
            { key: 'seizures', label: 'Seizures' },
            { key: 'preoxygenated', label: 'Pre-oxygenated' },
          ] as { key: keyof PatientState; label: string }[]
        ).map(({ key, label }) => (
          <label key={key} className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(patientState[key])}
              onChange={(e) => updatePatientState({ [key]: e.target.checked })}
              className="accent-blue-500"
            />
            <span className="text-xs text-gray-600">{label}</span>
          </label>
        ))}
      </div>
    </div>
  );
}
