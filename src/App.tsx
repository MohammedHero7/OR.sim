import React, { useState } from 'react';
import { Activity, LayoutGrid, List, BookOpen, Users, LogOut } from 'lucide-react';
import { SimulationProvider, useSim } from './context/SimulationContext';
import { AuthProvider, useAuth } from './auth/AuthContext';
import ScenarioSelector from './components/ScenarioSelector';
import VitalMonitor from './components/monitor/VitalMonitor';
import PatientAvatar from './components/patient/PatientAvatar';
import ActionTimeline from './components/timeline/ActionTimeline';
import InterventionsConsole from './components/interventions/InterventionsConsole';
import ProcedureCompletion from './components/completion/ProcedureCompletion';
import LibraryView from './components/library/LibraryView';
import GroupsView from './components/groups/GroupsView';
import SignInPanel from './components/auth/SignInPanel';
import { EditorProvider, useEditor } from './editor/EditorContext';
import EditableElement from './editor/wrappers/EditableElement';
import EditorToolbar from './editor/ui/EditorToolbar';
import PropertiesPanel from './editor/ui/PropertiesPanel';
import DynamicLayer from './editor/ui/DynamicLayer';
import GridOverlay from './editor/ui/GridOverlay';
import EditModeToggle from './editor/ui/EditModeToggle';

type View = 'scenarios' | 'simulator' | 'library' | 'groups';

function AppShell() {
  const { selectedScenario, isRunning } = useSim();
  const { user, loading, signOut } = useAuth();
  const [view, setView] = useState<View>('scenarios');
  const [showCompletion, setShowCompletion] = useState(false);

  if (loading) {
    return (
      <div className="h-screen flex items-center justify-center bg-slate-100 text-gray-500 text-sm">
        Loading…
      </div>
    );
  }

  if (!user) {
    return <SignInPanel />;
  }

  return (
    <div className="h-screen flex flex-col bg-gray-100 lg:overflow-hidden" style={{ fontFamily: "'Inter', system-ui, sans-serif" }}>
      {/* Top nav bar */}
      <header className="flex-shrink-0 h-11 bg-slate-900 border-b border-slate-700 flex items-center justify-between px-4 z-20">
        <div className="flex items-center gap-3">
          <Activity size={16} className="text-green-400" />
          <span className="text-white text-sm font-bold tracking-tight">MedSick</span>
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
          <NavBtn
            active={view === 'library'}
            onClick={() => setView('library')}
            icon={<BookOpen size={13} />}
            label="Library"
          />
          <NavBtn
            active={view === 'groups'}
            onClick={() => setView('groups')}
            icon={<Users size={13} />}
            label="Groups"
          />
          <EditModeToggle />
          {/* User chip */}
          <div className="hidden sm:flex items-center gap-1.5 ml-2 px-2 py-1 rounded bg-slate-800/60 border border-slate-700">
            {user.avatarUrl ? (
              <img src={user.avatarUrl} alt="" className="w-5 h-5 rounded-full" />
            ) : (
              <div className="w-5 h-5 rounded-full bg-blue-500 text-white text-xs flex items-center justify-center font-bold">
                {user.displayName.slice(0, 1).toUpperCase()}
              </div>
            )}
            <span className="text-xs text-slate-200">{user.displayName}</span>
            {user.guest && (
              <span className="text-xs text-amber-400 italic">guest</span>
            )}
            <button
              onClick={signOut}
              className="ml-1 text-xs text-slate-400 hover:text-white"
              title="Sign out"
            >
              <LogOut size={12} />
            </button>
          </div>
          {isRunning && (
            <div className="ml-2 flex items-center gap-1.5 text-xs text-green-400">
              <div className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
              <span className="hidden sm:block font-medium">{selectedScenario?.name}</span>
            </div>
          )}
        </div>
      </header>

      {/* Main content — fixed pane on desktop, scrollable column on mobile/tablet */}
      <div className="flex-1 overflow-y-auto lg:overflow-hidden">
        {view === 'library' ? (
          <LibraryView />
        ) : view === 'groups' ? (
          <GroupsView onOpenSimulator={() => setView('simulator')} />
        ) : view === 'scenarios' || !selectedScenario ? (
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

      <DynamicLayer />
      <GridOverlay />
      <EditorToolbar />
      <PropertiesPanel />
    </div>
  );
}

function SimulatorLayout({ onShowCompletion }: { onShowCompletion: () => void }) {
  const editor = useEditor();
  // Responsive layout: stack vertically on phones, two-row grid on tablets+,
  // four-pane on desktop.  Using utility classes so no JS measurement is
  // needed and the layout reflows live as the window resizes.
  return (
    <div
      className="h-full relative grid grid-cols-1 lg:grid-cols-[minmax(180px,22%)_1fr] grid-rows-[auto_auto] lg:grid-rows-[55%_45%]"
      onClick={() => editor.enabled && editor.setSelected(null)}
    >
      {/* Patient avatar */}
      <EditableElement
        id="panel.patient-avatar"
        mode="transform"
        className="overflow-hidden border-b border-gray-300 lg:border-r lg:border-b-0 min-h-[180px] lg:min-h-0"
      >
        <PatientAvatar />
      </EditableElement>

      {/* Vital monitor */}
      <EditableElement
        id="panel.vital-monitor"
        mode="transform"
        className="overflow-hidden border-b border-gray-300 min-h-[320px] lg:min-h-0"
      >
        <VitalMonitor onShowCompletion={onShowCompletion} />
      </EditableElement>

      {/* Bottom: action timeline + interventions — stack on tablet, side-by-side on desktop */}
      <EditableElement
        id="panel.action-timeline"
        mode="transform"
        className="overflow-hidden border-b lg:border-b-0 lg:border-r border-gray-200 min-h-[200px] lg:min-h-0 lg:col-span-1"
      >
        <ActionTimeline />
      </EditableElement>
      <EditableElement
        id="panel.interventions"
        mode="transform"
        className="overflow-hidden min-h-[300px] lg:min-h-0"
      >
        <InterventionsConsole />
      </EditableElement>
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
    <AuthProvider>
      <SimulationProvider>
        <EditorProvider>
          <AppShell />
        </EditorProvider>
      </SimulationProvider>
    </AuthProvider>
  );
}
