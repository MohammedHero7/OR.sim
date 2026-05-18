import React, { useState } from 'react';
import { Activity, LayoutGrid, List } from 'lucide-react';
import { SimulationProvider, useSim } from './context/SimulationContext';
import ScenarioSelector from './components/ScenarioSelector';
import VitalMonitor from './components/monitor/VitalMonitor';
import PatientAvatar from './components/patient/PatientAvatar';
import ActionTimeline from './components/timeline/ActionTimeline';
import InterventionsConsole from './components/interventions/InterventionsConsole';
import ProcedureCompletion from './components/completion/ProcedureCompletion';

type View = 'scenarios' | 'simulator';

function AppShell() {
  const { selectedScenario, isRunning, patientState } = useSim();
  const [view, setView] = useState<View>('scenarios');
  const [showCompletion, setShowCompletion] = useState(false);

  return (
    <div className="h-screen flex flex-col bg-gray-100 overflow-hidden" style={{ fontFamily: "'Inter', system-ui, sans-serif" }}>
      {/* Top nav bar */}
      <header className="flex-shrink-0 h-11 bg-slate-900 border-b border-slate-700 flex items-center justify-between px-4 z-20">
        <div className="flex items-center gap-3">
          <Activity size={16} className="text-green-400" />
          <span className="text-white text-sm font-bold tracking-tight">Project Monica</span>
          <span className="text-slate-500 text-xs hidden sm:block">Anesthesia OR Simulator</span>
        </div>

        <div className="flex items-center gap-1">
          <NavBtn
            active={view === 'scenarios'}
            onClick={() => setView('scenarios')}
            icon={<List size={13} />}
            label="Scenarios"
          />
          <NavBtn
            active={view === 'simulator'}
            onClick={() => setView('simulator')}
            icon={<LayoutGrid size={13} />}
            label="Simulator"
            disabled={!selectedScenario}
          />
          {isRunning && (
            <div className="ml-2 flex items-center gap-1.5 text-xs text-green-400">
              <div className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
              <span className="hidden sm:block font-medium">{selectedScenario?.name}</span>
            </div>
          )}
        </div>
      </header>

      {/* Main content */}
      <div className="flex-1 overflow-hidden">
        {view === 'scenarios' || !selectedScenario ? (
          <div className="h-full overflow-y-auto">
            <ScenarioSelector />
            {selectedScenario && (
              <div className="fixed bottom-6 right-6 z-50">
                <button
                  onClick={() => setView('simulator')}
                  className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white px-5 py-3 rounded-xl font-semibold text-sm shadow-2xl transition-all"
                >
                  <LayoutGrid size={16} />
                  Open Simulator
                </button>
              </div>
            )}
          </div>
        ) : (
          <SimulatorLayout onShowCompletion={() => setShowCompletion(true)} />
        )}
      </div>

      {/* Completion Modal */}
      {showCompletion && (
        <ProcedureCompletion
          onContinue={() => {
            setShowCompletion(false);
            setView('scenarios');
          }}
        />
      )}
    </div>
  );
}

function SimulatorLayout({ onShowCompletion }: { onShowCompletion: () => void }) {
  return (
    <div className="h-full grid" style={{ gridTemplateRows: '55% 45%', gridTemplateColumns: '100%' }}>
      {/* Top row */}
      <div className="flex overflow-hidden border-b border-gray-300">
        {/* Patient avatar */}
        <div className="flex-shrink-0 overflow-hidden" style={{ width: '22%' }}>
          <PatientAvatar />
        </div>
        {/* Vital monitor */}
        <div className="flex-1 overflow-hidden">
          <VitalMonitor onShowCompletion={onShowCompletion} />
        </div>
      </div>

      {/* Bottom row */}
      <div className="flex overflow-hidden">
        {/* Action timeline */}
        <div className="flex-shrink-0 overflow-hidden" style={{ width: '30%' }}>
          <ActionTimeline />
        </div>
        {/* Interventions console */}
        <div className="flex-1 overflow-hidden border-l border-gray-200">
          <InterventionsConsole />
        </div>
      </div>
    </div>
  );
}

function NavBtn({
  active,
  onClick,
  icon,
  label,
  disabled,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed
        ${active ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-800'}`}
    >
      {icon}
      {label}
    </button>
  );
}

export default function App() {
  return (
    <SimulationProvider>
      <AppShell />
    </SimulationProvider>
  );
}
