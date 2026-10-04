import React, { useState, lazy, Suspense } from 'react';
import { LayoutGrid, List, BookOpen, Users, LogOut } from 'lucide-react';
import { SimulationProvider, useSim } from './context/SimulationContext';
import { AuthProvider, useAuth } from './auth/AuthContext';
import ScenarioSelector from './components/ScenarioSelector';
import VitalMonitor from './components/monitor/VitalMonitor';
import PatientAvatar from './components/patient/PatientAvatar';
import ActionTimeline from './components/timeline/ActionTimeline';
import InterventionsConsole from './components/interventions/InterventionsConsole';
import SignInPanel from './components/auth/SignInPanel';

// Heavy views load on demand so the first paint (sign-in / scenario list)
// doesn't wait for the library images, groups dashboard, or completion report.
const ProcedureCompletion = lazy(() => import('./components/completion/ProcedureCompletion'));
const LibraryView = lazy(() => import('./components/library/LibraryView'));
const GroupsView = lazy(() => import('./components/groups/GroupsView'));

function ViewLoading() {
  return (
    <div className="h-full flex items-center justify-center">
      <span className="font-mono text-xs tracking-[0.3em] text-[#5E7A77]">LOADING</span>
    </div>
  );
}

type View = 'scenarios' | 'simulator' | 'library' | 'groups';

// An invite link (?invite=CODE) should land the visitor in the Groups view,
// where the join prompt lives — otherwise the link silently does nothing.
function hasInviteParam(): boolean {
  try {
    return new URLSearchParams(window.location.search).has('invite');
  } catch {
    return false;
  }
}

function AppShell() {
  const { selectedScenario, isRunning } = useSim();
  const { user, loading, signOut } = useAuth();
  const [view, setView] = useState<View>(() => (hasInviteParam() ? 'groups' : 'scenarios'));
  const [showCompletion, setShowCompletion] = useState(false);

  if (loading) {
    return (
      <div className="h-screen flex flex-col items-center justify-center gap-4 bg-[#0A1212]">
        <svg viewBox="0 0 240 28" className="w-48 h-7" aria-hidden="true">
          <path
            d="M0,16 L40,16 L45,4 L50,26 L55,16 L100,16 L105,4 L110,26 L115,16 L160,16 L165,4 L170,26 L175,16 L240,16"
            fill="none"
            stroke="#2FE08A"
            strokeWidth="1.5"
            className="or-trace"
          />
        </svg>
        <span className="font-mono text-xs tracking-[0.3em] text-[#5E7A77]">LOADING</span>
      </div>
    );
  }

  if (!user) {
    return <SignInPanel />;
  }

  return (
    <div className="h-screen flex flex-col bg-[#0A1212] lg:overflow-hidden" style={{ fontFamily: "'Inter', system-ui, sans-serif" }}>
      {/* Top nav bar */}
      <header className="flex-shrink-0 h-14 bg-[#0C1616] border-b border-[rgba(148,196,189,0.12)] flex items-center justify-between px-4 sm:px-6 z-20">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-md border border-[rgba(47,224,138,0.4)] bg-[rgba(47,224,138,0.08)] flex items-center justify-center">
            <svg viewBox="0 0 18 18" className="w-[18px] h-[18px]" aria-hidden="true">
              <polyline
                points="1,10 5,10 6.5,7 8.5,14 10,4 11.5,10 17,10"
                fill="none"
                stroke="#2FE08A"
                strokeWidth="1.5"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            </svg>
          </div>
          <div className="leading-tight">
            <span className="font-display text-white text-sm font-bold tracking-tight block">MedSick</span>
            <span className="font-mono text-[9px] tracking-[0.2em] text-[#5E7A77] hidden sm:block">ANESTHESIA OR SIMULATOR</span>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <NavBtn
            active={view === 'scenarios'}
            onClick={() => {
              if (!isRunning) {
                setView('scenarios');
              }
            }}
            icon={<List size={13} />}
            label="Scenarios"
            disabled={isRunning}
          />
          <NavBtn
            active={view === 'simulator'}
            onClick={() => {
              if (selectedScenario) {
                setView('simulator');
              }
            }}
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
          {/* User chip */}
          <div className="hidden sm:flex items-center gap-2 ml-3 px-3 py-1.5 rounded-md bg-[rgba(148,196,189,0.06)] border border-[rgba(148,196,189,0.14)]">
            {user.avatarUrl ? (
              <img src={user.avatarUrl} alt="" className="w-5 h-5 rounded-full ring-1 ring-[rgba(148,196,189,0.3)]" />
            ) : (
              <div className="w-5 h-5 rounded-full bg-[rgba(47,224,138,0.15)] border border-[rgba(47,224,138,0.4)] text-[#2FE08A] text-[10px] flex items-center justify-center font-bold">
                {user.displayName.slice(0, 1).toUpperCase()}
              </div>
            )}
            <span className="text-xs text-[#C4D8D5] font-medium">{user.displayName}</span>
            {user.guest && (
              <span className="font-mono text-[9px] tracking-wider text-[#F5B83D]">GUEST</span>
            )}
            <button
              onClick={signOut}
              className="or-focus ml-1 text-[#6B8783] hover:text-[#2FE08A] transition-colors"
              title="Sign out"
            >
              <LogOut size={12} />
            </button>
          </div>
          {isRunning && (
            <div className="ml-3 flex items-center gap-2 px-3 py-1.5 rounded-md bg-[rgba(47,224,138,0.08)] border border-[rgba(47,224,138,0.4)] text-xs text-[#9FF0C8]">
              <div className="w-1.5 h-1.5 rounded-full bg-[#2FE08A] animate-pulse" />
              <span className="hidden sm:block font-mono text-[10px] tracking-wide">{selectedScenario?.name}</span>
            </div>
          )}
        </div>
      </header>

      {/* Main content — fixed pane on desktop, scrollable column on mobile/tablet */}
      <div className="flex-1 overflow-y-auto lg:overflow-hidden or-scroll bg-[#0A1212]">
        {view === 'library' ? (
          <Suspense fallback={<ViewLoading />}>
            <LibraryView />
          </Suspense>
        ) : view === 'groups' ? (
          <Suspense fallback={<ViewLoading />}>
            {/* keyed by account: signing in from the guest gate starts fresh */}
            <GroupsView key={user?.id ?? 'anon'} onOpenSimulator={() => setView('simulator')} />
          </Suspense>
        ) : view === 'scenarios' || !selectedScenario ? (
          <div className="h-full overflow-y-auto or-scroll">
            <ScenarioSelector />
            {selectedScenario && (
              <div className="fixed bottom-8 right-8 z-50">
                <button
                  onClick={() => setView('simulator')}
                  className="or-focus flex items-center gap-2 bg-[#2FE08A] hover:bg-[#4BEAA0] text-[#06140D] px-6 py-3 rounded-lg font-semibold text-sm shadow-[0_0_24px_rgba(47,224,138,0.35)] transition-colors"
                >
                  <LayoutGrid size={16} />
                  Open simulator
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
        <Suspense fallback={null}>
          <ProcedureCompletion
            onContinue={() => {
              setShowCompletion(false);
              setView('scenarios');
            }}
          />
        </Suspense>
      )}

    </div>
  );
}

function SimulatorLayout({ onShowCompletion }: { onShowCompletion: () => void }) {
  return (
    <div className="h-full relative grid grid-cols-1 lg:grid-cols-[minmax(180px,22%)_1fr] grid-rows-[auto_auto] lg:grid-rows-[55%_45%]">
      {/* Patient avatar */}
      <div className="overflow-hidden border-b border-gray-300 lg:border-r lg:border-b-0 min-h-[180px] lg:min-h-0">
        <PatientAvatar />
      </div>

      {/* Vital monitor */}
      <div className="overflow-hidden border-b border-gray-300 min-h-[320px] lg:min-h-0">
        <VitalMonitor onShowCompletion={onShowCompletion} />
      </div>

      {/* Bottom: action timeline + interventions — stack on tablet, side-by-side on desktop */}
      <div className="overflow-hidden border-b lg:border-b-0 lg:border-r border-gray-200 min-h-[200px] lg:min-h-0 lg:col-span-1">
        <ActionTimeline />
      </div>
      <div className="overflow-hidden min-h-[300px] lg:min-h-0">
        <InterventionsConsole />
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
      className={`or-focus relative flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium transition-colors disabled:opacity-35 disabled:cursor-not-allowed
        ${active ? 'text-[#E8F2F0] bg-[rgba(148,196,189,0.08)]' : 'text-[#7E9A96] hover:text-[#E8F2F0] hover:bg-[rgba(148,196,189,0.05)]'}`}
    >
      {icon}
      {label}
      <span
        className={`absolute left-3 right-3 -bottom-[1px] h-[2px] rounded-full transition-opacity ${
          active ? 'bg-[#2FE08A] opacity-100' : 'opacity-0'
        }`}
      />
    </button>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <SimulationProvider>
        <AppShell />
      </SimulationProvider>
    </AuthProvider>
  );
}
