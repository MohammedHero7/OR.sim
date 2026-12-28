import React, { useState } from 'react';
import { Pill, Wind, Settings, Gauge } from 'lucide-react';
import MedicationPanel from './MedicationPanel';
import AirwayPanel from './AirwayPanel';
import VentilatorPanel from './VentilatorPanel';
import { SliderRow, Toggle, SelectBox } from './controls';
import { useSim } from '../../context/SimulationContext';
import { PatientState } from '../../types';

type Tab = 'medications' | 'airway' | 'ventilator' | 'settings';

export default function InterventionsConsole() {
  const [activeTab, setActiveTab] = useState<Tab>('medications');
  const { patientState } = useSim();

  const tabs: { id: Tab; label: string; icon: React.ReactNode; subtle?: string }[] = [
    { id: 'medications', label: 'Medications', icon: <Pill size={13} /> },
    { id: 'airway', label: 'Airway and resus', icon: <Wind size={13} /> },
    {
      id: 'ventilator',
      label: 'Ventilator',
      icon: <Gauge size={13} />,
      subtle: patientState.isIntubated ? undefined : 'intubate first',
    },
    { id: 'settings', label: 'Instructor', icon: <Settings size={13} /> },
  ];

  return (
    <div className="h-full flex flex-col bg-canvas">
      {/* Tab bar */}
      <div role="tablist" aria-label="Interventions" className="flex border-b border-line bg-surface overflow-x-auto no-scrollbar flex-shrink-0">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`or-focus flex items-center gap-1.5 px-3 sm:px-4 h-11 text-[13px] font-semibold transition-colors border-b-2 whitespace-nowrap
              ${activeTab === tab.id
                ? 'border-accent text-accent'
                : 'border-transparent text-ink-2 hover:text-ink hover:bg-sunken'
              }`}
          >
            {tab.icon}
            {tab.label}
            {tab.subtle && (
              <span className="text-xs font-normal text-warn">({tab.subtle})</span>
            )}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-hidden">
        {activeTab === 'medications' && <MedicationPanel />}
        {activeTab === 'airway' && (
          <div className="h-full overflow-y-auto or-scroll p-3">
            <AirwayPanel />
          </div>
        )}
        {activeTab === 'ventilator' && (
          <div className="h-full overflow-y-auto or-scroll">
            <VentilatorPanel />
          </div>
        )}
        {activeTab === 'settings' && (
          <div className="h-full overflow-y-auto or-scroll p-4">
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
    { key: 'hr', label: 'Heart rate (bpm)', min: 0, max: 220 },
    { key: 'bpSys', label: 'Systolic BP (mmHg)', min: 0, max: 220 },
    { key: 'bpDia', label: 'Diastolic BP (mmHg)', min: 0, max: 140 },
    { key: 'spo2', label: 'SpO₂ (%)', min: 0, max: 100 },
    { key: 'etco2', label: 'EtCO₂ (mmHg)', min: 0, max: 120 },
    { key: 'rr', label: 'Respiratory rate (/min)', min: 0, max: 50 },
    { key: 'bis', label: 'BIS', min: 0, max: 100 },
    { key: 'temp', label: 'Temperature (°C)', min: 30, max: 43 },
    { key: 'tof', label: 'TOF (0-4)', min: 0, max: 4 },
  ];

  return (
    <div className="space-y-5">
      <p className="text-sm text-ink font-semibold flex items-center gap-1.5">
        <Settings size={12} />
        Set the patient's state by hand
      </p>

      <div className="rounded-lg border border-line bg-surface p-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-x-6 gap-y-4">
        {fields.map(({ key, label, min, max }) => (
          <SliderRow
            key={key}
            label={label}
            min={min}
            max={max}
            step={key === 'temp' ? 0.1 : 1}
            value={patientState[key] as number}
            onChange={(v) => updatePatientState({ [key]: v })}
          />
        ))}
      </div>

      {/* Rhythm selector */}
      <div>
        <label className="block text-[13px] text-ink-2 mb-1.5">ECG rhythm</label>
        <SelectBox
          value={patientState.rhythm}
          onChange={(v) => updatePatientState({ rhythm: v as PatientState['rhythm'] })}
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
        </SelectBox>
      </div>

      {/* Boolean toggles */}
      <div className="rounded-lg border border-line bg-surface p-4 grid grid-cols-2 xl:grid-cols-4 gap-3">
        {(
          [
            { key: 'isApneic', label: 'Apneic' },
            { key: 'isIntubated', label: 'Intubated' },
            { key: 'isParalyzed', label: 'Paralyzed' },
            { key: 'isMasked', label: 'Masked' },
            { key: 'isArrested', label: 'Cardiac arrest' },
            { key: 'fasciculations', label: 'Fasciculations' },
            { key: 'seizures', label: 'Seizures' },
            { key: 'preoxygenated', label: 'Pre-oxygenated' },
          ] as { key: keyof PatientState; label: string }[]
        ).map(({ key, label }) => (
          <label key={key} className="flex items-center gap-2.5 cursor-pointer">
            <Toggle
              checked={Boolean(patientState[key])}
              onChange={(v) => updatePatientState({ [key]: v })}
            />
            <span className="text-[13px] text-ink-2">{label}</span>
          </label>
        ))}
      </div>
    </div>
  );
}
