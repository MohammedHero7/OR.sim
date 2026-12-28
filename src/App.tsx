import React, { useRef, useState, lazy, Suspense } from 'react';
import { LayoutGrid, List, BookOpen, Users, LogOut } from 'lucide-react';
import { SimulationProvider, useSim } from './context/SimulationContext';
import { AuthProvider, useAuth } from './auth/AuthContext';
import ScenarioSelector from './components/ScenarioSelector';
import VitalMonitor from './components/monitor/VitalMonitor';
import VitalsStrip from './components/monitor/VitalsStrip';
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
      <span className="tabular-nums text-xs text-ink-3">Loading</span>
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
      <div className="h-screen flex flex-col items-center justify-center gap-4 bg-canvas">
        <svg viewBox="0 0 240 28" className="w-48 h-7" aria-hidden="true">
          <path
            d="M0,16 L40,16 L45,4 L50,26 L55,16 L100,16 L105,4 L110,26 L115,16 L160,16 L165,4 L170,26 L175,16 L240,16"
            fill="none"
            stroke="#0A6C7D"
            strokeWidth="1.5"
            className="or-trace"
          />
        </svg>
        <span className="tabular-nums text-xs text-ink-3">Loading</span>
      </div>
    );
  }

  if (!user) {
    return <SignInPanel />;
  }

  const navButtons = (
    <>
      <NavBtn
        active={view === 'scenarios'}
        onClick={() => {
          if (!isRunning) {
            setView('scenarios');
          }
        }}
        icon={<List size={16} />}
        label="Cases"
        disabled={isRunning}
      />
      <NavBtn
        active={view === 'simulator'}
        onClick={() => {
          if (selectedScenario) {
            setView('simulator');
          }
        }}
        icon={<LayoutGrid size={16} />}
        label="Simulator"
        disabled={!selectedScenario}
      />
      <NavBtn
        active={view === 'library'}
        onClick={() => setView('library')}
        icon={<BookOpen size={16} />}
        label="Library"
      />
      <NavBtn
        active={view === 'groups'}
        onClick={() => setView('groups')}
        icon={<Users size={16} />}
        label="Groups"
      />
    </>
  );

  return (
    <div className="h-[100dvh] flex flex-col bg-canvas overflow-hidden" style={{ fontFamily: "'Inter', system-ui, sans-serif" }}>
      {/* Top nav bar */}
      <header className="flex-shrink-0 h-14 bg-surface border-b border-line flex items-center justify-between px-4 sm:px-6 z-20">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-md border border-accent/40 bg-accent-soft flex items-center justify-center">
            <svg viewBox="0 0 18 18" className="w-[18px] h-[18px]" aria-hidden="true">
              <polyline
                points="1,10 5,10 6.5,7 8.5,14 10,4 11.5,10 17,10"
                fill="none"
                stroke="#0A6C7D"
                strokeWidth="1.5"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            </svg>
          </div>
          <div className="leading-tight">
            <span className="font-display text-ink text-base font-bold tracking-tight block">MedSick</span>
            <span className="text-[11px] tracking-wide text-ink-3 hidden sm:block">Anesthesia OR simulator</span>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <nav aria-label="Main" className="hidden sm:flex items-center gap-1">{navButtons}</nav>
          {/* User chip */}
          <div className="flex items-center gap-2 ml-1 sm:ml-3 px-2.5 h-9 rounded-md bg-sunken border border-line">
            {user.avatarUrl ? (
              <img src={user.avatarUrl} alt="" className="w-5 h-5 rounded-full ring-1 ring-line-strong" />
            ) : (
              <div className="w-5 h-5 rounded-full bg-accent-soft border border-accent/40 text-accent text-[11px] flex items-center justify-center font-bold">
                {user.displayName.slice(0, 1).toUpperCase()}
              </div>
            )}
            <span className="text-[13px] text-ink-2 font-medium max-w-[7rem] truncate">{user.displayName}</span>
            {user.guest && (
              <span className="hidden sm:inline text-xs text-ink-3">Guest</span>
            )}
            <button
              onClick={signOut}
              className="or-focus ml-1 text-ink-3 hover:text-accent transition-colors"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut size={14} />
            </button>
          </div>
        </div>
      </header>

      {/* Main content — fixed pane on desktop, scrollable column on mobile/tablet */}
      <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden or-scroll bg-canvas">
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
              <div className="fixed bottom-20 right-4 sm:bottom-8 sm:right-8 z-40">
                <button
                  onClick={() => setView('simulator')}
                  className="or-focus flex items-center gap-2 bg-accent hover:bg-accent-dark text-white px-6 py-3 rounded-lg font-semibold text-sm shadow-lg transition-colors"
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

      {/* Phones: the four sections sit within thumb reach */}
      <nav aria-label="Main" className="sm:hidden flex-shrink-0 grid grid-cols-4 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]">
        {navButtons}
      </nav>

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
  const monitorRef = useRef<HTMLDivElement>(null);
  // Desktop: patient and record on the left, monitor over the drug tray on the
  // right. Smaller screens scroll in the order you need things in a hurry.
  return (
    <>
      <VitalsStrip monitorRef={monitorRef} />
      <div className="lg:h-full flex flex-col lg:flex-row gap-px bg-line-strong">
        <div className="flex flex-col gap-px min-w-0 lg:flex-1">
          <div ref={monitorRef} className="h-[500px] lg:h-auto lg:flex-[58_1_0] min-h-0">
            <VitalMonitor onShowCompletion={onShowCompletion} />
          </div>
          <div className="h-[600px] lg:h-auto lg:flex-[42_1_0] min-h-0">
            <InterventionsConsole />
          </div>
        </div>
        <div className="flex flex-col gap-px min-w-0 lg:order-first lg:w-[21%] lg:min-w-[272px]">
          <div className="h-[420px] lg:h-auto lg:flex-[45_1_0] min-h-0">
            <PatientAvatar />
          </div>
          <div className="h-[420px] lg:h-auto lg:flex-[55_1_0] min-h-0">
            <ActionTimeline />
          </div>
        </div>
      </div>
    </>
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
      aria-current={active ? 'page' : undefined}
      className={`or-focus flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 h-14 sm:h-9 sm:px-3 sm:rounded-md text-xs sm:text-[13px] font-medium transition-colors disabled:opacity-45 disabled:cursor-not-allowed
        ${active ? 'text-accent sm:bg-accent-soft font-semibold' : 'text-ink-2 enabled:hover:text-ink enabled:hover:bg-sunken'}`}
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
        <AppShell />
      </SimulationProvider>
    </AuthProvider>
  );
}
