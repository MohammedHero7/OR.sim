import { lazy, Suspense } from 'react';
import { useSim } from '../../context/SimulationContext';

// Lazy so three.js + the GLB loader only download when the simulator opens,
// not on first paint of the sign-in / scenario screens.
const Patient3D = lazy(() => import('./Patient3D'));

export default function PatientAvatar() {
  const { patientState: s, selectedScenario } = useSim();

  const isCriticallyIll = s.spo2 < 88 || (s.bpSys > 0 && s.bpSys < 70) || s.isArrested;

  return (
    <div className="h-full flex flex-col bg-gradient-to-b from-slate-50 to-gray-100 border-r border-gray-200">
      {/* Header */}
      <div className="px-4 py-3 border-b border-gray-200 bg-white">
        <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wider">Patient</h2>
        {selectedScenario && (
          <p className="text-xs text-gray-500 mt-0.5 truncate">
            {selectedScenario.patientInfo.name} · {selectedScenario.patientInfo.age}yo · {selectedScenario.patientInfo.weight}kg
          </p>
        )}
      </div>

      {/* 3D patient */}
      <div className="flex-1 min-h-0 relative">
        <Suspense fallback={null}>
          <Patient3D />
        </Suspense>
        {s.status === 'dead' && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/40 text-white text-sm font-semibold">
            DECEASED
          </div>
        )}
      </div>

      {/* Status block */}
      <div className="px-3 pb-3 pt-2 space-y-2">
        <div>
          <div className="flex justify-between text-xs text-gray-500 mb-1">
            <span>SpO2</span>
            <span className={`font-bold ${s.spo2 < 90 ? 'text-red-600' : s.spo2 < 95 ? 'text-yellow-600' : 'text-green-600'}`}>
              {Math.round(s.spo2)}%
            </span>
          </div>
          <div className="h-1.5 bg-gray-200 rounded-full overflow-hidden">
            <div className="h-full rounded-full transition-all duration-700"
              style={{
                width: `${s.spo2}%`,
                background: s.spo2 < 85 ? '#ef4444' : s.spo2 < 95 ? '#eab308' : '#22c55e',
              }}
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 text-xs">
          <Mini label="HR" value={s.hr ? `${s.hr}` : '--'} unit="bpm" alert={s.hr > 0 && (s.hr < 50 || s.hr > 120)} />
          <Mini label="BP" value={s.bpSys > 0 ? `${Math.round(s.bpSys)}/${Math.round(s.bpDia)}` : '--'} unit="mmHg" alert={s.bpSys > 0 && (s.bpSys < 90 || s.bpSys > 160)} />
          <Mini label="T" value={s.temp.toFixed(1)} unit="°C" alert={s.temp > 38.3 || s.temp < 35.5} />
        </div>

        <div className="space-y-1">
          {isCriticallyIll && <Alert tone="red" pulse>CRITICAL — IMMEDIATE ACTION</Alert>}
          {s.isArrested && <Alert tone="red" pulse>CARDIAC ARREST — BEGIN CPR</Alert>}
          {s.status === 'dead' && <Alert tone="gray">DECEASED</Alert>}
          {s.seizures && <Alert tone="red" pulse>SEIZURE ACTIVITY</Alert>}
          {s.isBronchospasm && <Alert tone="red">BRONCHOSPASM · high PIP</Alert>}
          {s.cyanosis > 0.3 && <Alert tone="blue">Visible cyanosis</Alert>}
          {s.pallor > 0.3 && <Alert tone="gray">Pale · likely hypovolemic</Alert>}
          {s.flushing > 0.3 && <Alert tone="red">Flushed · histamine / anaphylaxis</Alert>}
          {s.fasciculations && !s.isArrested && <Alert tone="orange">Fasciculations</Alert>}
          {s.sweating && !s.isArrested && <Alert tone="orange">Diaphoretic</Alert>}
          {s.temp > 38.5 && <Alert tone="red">Hyperthermia {s.temp.toFixed(1)}°C</Alert>}
          {s.glucose < 70 && <Alert tone="yellow">Hypoglycemia {s.glucose} mg/dL</Alert>}
        </div>

        {selectedScenario && (
          <div className="text-xs text-gray-500 border-t border-gray-200 pt-2">
            <div className="font-medium text-gray-600 truncate">{selectedScenario.patientInfo.procedure}</div>
            <div>ASA {selectedScenario.patientInfo.asa} · Wt {selectedScenario.patientInfo.weight}kg · Ht {selectedScenario.patientInfo.height}cm</div>
            {selectedScenario.patientInfo.allergies[0] !== 'NKDA' && (
              <div className="text-red-600 font-semibold truncate">Allergy: {selectedScenario.patientInfo.allergies.join(', ')}</div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Mini({ label, value, unit, alert }: { label: string; value: string; unit: string; alert?: boolean }) {
  return (
    <div className={`rounded border px-2 py-1 ${alert ? 'bg-red-50 border-red-300' : 'bg-white border-gray-200'}`}>
      <div className="text-[10px] uppercase tracking-wider text-gray-500">{label}</div>
      <div className={`font-bold text-sm tabular-nums ${alert ? 'text-red-700' : 'text-gray-800'}`}>{value}</div>
      <div className="text-[9px] text-gray-400">{unit}</div>
    </div>
  );
}

function Alert({ tone, pulse, children }: { tone: 'red' | 'yellow' | 'orange' | 'blue' | 'gray'; pulse?: boolean; children: React.ReactNode }) {
  const map = {
    red: 'bg-red-100 text-red-700 border-red-300',
    yellow: 'bg-yellow-100 text-yellow-700 border-yellow-300',
    orange: 'bg-orange-100 text-orange-700 border-orange-300',
    blue: 'bg-blue-100 text-blue-700 border-blue-300',
    gray: 'bg-gray-200 text-gray-700 border-gray-400',
  } as const;
  return (
    <div className={`text-xs rounded px-2 py-1 border font-semibold ${map[tone]} ${pulse ? 'animate-pulse' : ''}`}>
      {children}
    </div>
  );
}
