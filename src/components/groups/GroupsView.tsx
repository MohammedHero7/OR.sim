import { useEffect, useState, useCallback } from 'react';
import {
  Users,
  Plus,
  Link2,
  Trash2,
  Copy,
  Check,
  ChevronRight,
  Clipboard,
  X,
  UserPlus,
  ArrowLeft,
  Sparkles,
  KeyRound,
  Crown,
  Lock,
  Pencil,
} from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { CustomScenario } from '../../types';
import {
  Group,
  GroupMember,
  CaseRecord,
  InviteTarget,
  listMyGroups,
  createGroup,
  deleteGroup,
  listMembers,
  listCases,
  createCase,
  deleteCase,
  buildInviteUrl,
  ensureInvite,
  fetchGroupIfMember,
  inviteStatus,
  resetInviteCode,
  InviteLookupBlockedError,
  InviteRevokedError,
  findGroupByInvite,
  joinGroup,
  readInviteFromUrl,
  clearInviteFromUrl,
} from '../../lib/groups';
import { SCENARIOS } from '../../data/scenarios';
import { REGIONAL_TECHNIQUES } from '../../data/regional';
import { useSim } from '../../context/SimulationContext';
import ScenarioBuilder from './ScenarioBuilder';
import CaseAttemptsModal from './CaseAttemptsModal';
import {
  listGroupScenarios,
  deleteCustomScenario,
  customScenarioToRuntime,
  listUnsharedGroupScenarios,
  shareLocalGroupScenarios,
  discardLocalGroupScenarios,
} from '../../lib/customScenarios';
import { uploadPendingAttempts } from '../../lib/caseAttempts';
import { HumanCheckFailedError, verifyHuman } from '../../lib/recaptcha';
import RecaptchaNotice from '../auth/RecaptchaNotice';
import { CATEGORY_LABELS, CHANNELS } from '../../data/scenarioMeta';

export default function GroupsView({ onOpenSimulator }: { onOpenSimulator: () => void }) {
  const { user } = useAuth();
  const [groups, setGroups] = useState<Group[]>([]);
  const [groupsLoaded, setGroupsLoaded] = useState(false);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [showJoinByCode, setShowJoinByCode] = useState(false);
  const [note, setNote] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [pendingInvite, setPendingInvite] = useState<InviteTarget | null>(null);
  const [joinBusy, setJoinBusy] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  const refreshGroups = useCallback(async () => {
    if (!user) return;
    // Owned *and* joined groups, so a group entered via an invite link stays
    // reachable instead of vanishing once you leave the detail view.
    // Guests can't read groups (the gate below asks them to sign in).
    if (!user.guest) setGroups(await listMyGroups(user.id));
    setGroupsLoaded(true);
  }, [user]);

  useEffect(() => {
    refreshGroups();
  }, [refreshGroups]);

  // Attempts recorded while they couldn't be uploaded (offline, older rules).
  useEffect(() => {
    if (user && !user.guest) void uploadPendingAttempts(user.id);
  }, [user]);

  // A resolved invite (from the link or a typed code). Members and the owner go
  // straight to the group; everyone else is asked for the name they want to
  // appear under — the leader cannot pre-fill it.
  const openInvite = useCallback(
    async (invite: InviteTarget) => {
      if (!user) return;
      if (!user.guest && (await fetchGroupIfMember(invite.groupId))) {
        // Already in it: re-joining is a no-op that also records the membership
        // for this account's other devices.
        await joinGroup(invite, user.displayName.slice(0, 100), user.id).catch(() => undefined);
        setPendingInvite(null);
        clearInviteFromUrl();
        await refreshGroups();
        setActiveGroupId(invite.groupId);
        setNote({ tone: 'success', text: `You're already in "${invite.groupName}".` });
        return;
      }
      setJoinError(null);
      setPendingInvite(invite);
    },
    [user, refreshGroups]
  );

  // Detect an invite URL (?invite=CODE).
  useEffect(() => {
    if (!user) return;
    const { code } = readInviteFromUrl();
    if (!code) return;
    let cancelled = false;
    (async () => {
      try {
        await verifyHuman('INVITE_LOOKUP');
        const invite = await findGroupByInvite(code);
        if (cancelled) return;
        if (!invite) {
          setNote({
            tone: 'error',
            text: `Invite code "${code}": No active group uses this code. It may be mistyped, its link may have been reset, or — for groups made before the latest update — the owner hasn't opened their Groups page since.`,
          });
          clearInviteFromUrl();
          return;
        }
        await openInvite(invite);
      } catch (e) {
        if (cancelled) return;
        setNote({ tone: 'error', text: (e as Error).message });
        if (e instanceof InviteRevokedError) clearInviteFromUrl();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, openInvite]);

  const confirmJoin = useCallback(
    async (displayName: string) => {
      if (!user || user.guest || !pendingInvite) return;
      const name = (displayName.trim() || user.displayName).slice(0, 100);
      const invite = pendingInvite;
      setJoinBusy(true);
      setJoinError(null);
      try {
        await verifyHuman('JOIN_GROUP');
        await joinGroup(invite, name, user.id);
      } catch (e) {
        setJoinError((e as Error).message);
        setJoinBusy(false);
        return;
      }
      // Close the prompt first so it can't be re-submitted while the list loads.
      setPendingInvite(null);
      setJoinBusy(false);
      clearInviteFromUrl();
      await refreshGroups();
      setActiveGroupId(invite.groupId);
      setNote({ tone: 'success', text: `Joined "${invite.groupName}" as ${name}.` });
    },
    [user, pendingInvite, refreshGroups]
  );

  if (!user) return null;

  // Groups are Google-only. Guests can use the rest of the app, but anything in
  // the Group section (creating, joining, cases) requires a real Google account
  // so membership is durable and shareable across devices.
  if (user.guest) {
    return (
      <div className="h-full overflow-y-auto bg-gradient-to-br from-blue-950 via-slate-900 to-slate-950">
        <div className="fixed inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-0 left-1/4 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl animate-pulse" />
          <div className="absolute -bottom-32 right-1/4 w-96 h-96 bg-purple-500/10 rounded-full blur-3xl animate-pulse" />
        </div>
        <div className="relative z-10 max-w-md mx-auto px-6 py-16">
          {note && (
            <div
              role={note.tone === 'error' ? 'alert' : 'status'}
              className={`mb-4 rounded-xl border px-4 py-3 text-sm ${
                note.tone === 'error' ? 'border-red-400/50 bg-red-500/15 text-red-200' : 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
              }`}
            >
              {note.text}
            </div>
          )}
          <GoogleSignInGate pendingGroupName={pendingInvite?.groupName ?? null} />
        </div>
      </div>
    );
  }

  const activeGroup = groups.find((g) => g.id === activeGroupId);

  return (
    <div className="h-full overflow-y-auto bg-gradient-to-br from-blue-950 via-slate-900 to-slate-950">
      {/* Animated background effects */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl animate-pulse" />
        <div className="absolute -bottom-32 right-1/4 w-96 h-96 bg-purple-500/10 rounded-full blur-3xl animate-pulse" />
      </div>

      <div className="relative z-10 max-w-6xl mx-auto px-6 py-8">
        {note && (
          <div
            role={note.tone === 'error' ? 'alert' : 'status'}
            className={`mb-6 rounded-xl border backdrop-blur-sm px-4 py-3 text-sm flex items-center justify-between gap-3 ${
              note.tone === 'error'
                ? 'border-red-400/50 bg-red-500/15 text-red-200'
                : 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
            }`}
          >
            <span>
              {note.tone === 'error' ? '⚠' : '✓'} {note.text}
            </span>
            <button
              onClick={() => setNote(null)}
              className="opacity-70 hover:opacity-100"
              aria-label="Dismiss"
            >
              <X size={14} />
            </button>
          </div>
        )}
        {!activeGroup ? (
          <>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-400 to-blue-500 flex items-center justify-center shadow-lg">
                  <Users size={22} className="text-white" />
                </div>
                <div>
                  <h1 className="text-3xl font-black text-transparent bg-clip-text bg-gradient-to-r from-purple-300 via-blue-300 to-white">
                    Groups &amp; Cases
                  </h1>
                  <p className="text-xs text-slate-400 mt-0.5">Organize scenarios and track student progress</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setShowJoinByCode(true)}
                  className="flex items-center gap-2 bg-white/10 hover:bg-white/20 border border-white/20 text-white text-sm font-bold px-4 py-2.5 rounded-lg transition-all"
                >
                  <KeyRound size={16} /> Join with a code
                </button>
                <button
                  onClick={() => setShowCreate(true)}
                  className="flex items-center gap-2 bg-gradient-to-r from-purple-500 to-blue-600 hover:from-purple-400 hover:to-blue-500 text-white text-sm font-bold px-4 py-2.5 rounded-lg shadow-lg shadow-purple-500/30 transition-all transform hover:scale-105"
                >
                  <Plus size={16} /> New Group
                </button>
              </div>
            </div>


            <p className="text-sm text-slate-300 mb-8 max-w-2xl">
              Create a group to organize scenarios for your trainees and share an invite link — each
              person picks their own name as they join. Trainees can also hop in from another group's
              link or by entering its code.
            </p>

            {!groupsLoaded ? (
              <div className="bg-white/5 rounded-xl border border-white/20 p-12 text-center text-sm text-slate-400" role="status">
                Loading your groups…
              </div>
            ) : groups.length === 0 ? (
              <div className="bg-white/5 rounded-xl border border-white/20 backdrop-blur-sm p-12 text-center">
                <Users size={32} className="mx-auto text-slate-400 mb-3" />
                <p className="text-sm text-slate-300 mb-5">
                  No groups yet. Create one to get started, or join an existing group with its code.
                </p>
                <div className="flex items-center justify-center gap-2">
                  <button
                    onClick={() => setShowCreate(true)}
                    className="flex items-center gap-2 bg-gradient-to-r from-purple-500 to-blue-600 hover:from-purple-400 hover:to-blue-500 text-white text-sm font-bold px-4 py-2.5 rounded-lg shadow-lg shadow-purple-500/30 transition-all"
                  >
                    <Plus size={16} /> New Group
                  </button>
                  <button
                    onClick={() => setShowJoinByCode(true)}
                    className="flex items-center gap-2 bg-white/10 hover:bg-white/20 border border-white/20 text-white text-sm font-bold px-4 py-2.5 rounded-lg transition-all"
                  >
                    <KeyRound size={16} /> Join with a code
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {groups.map((g) => {
                  const owned = g.ownerId === user.id;
                  return (
                    <button
                      key={g.id}
                      onClick={() => setActiveGroupId(g.id)}
                      className="text-left bg-gradient-to-br from-white/10 to-white/5 rounded-xl border border-white/20 hover:border-purple-400/50 hover:bg-white/15 shadow-lg hover:shadow-purple-500/20 transition-all transform hover:scale-105 p-5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-bold text-white text-lg">{g.name}</div>
                        <span
                          className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                            owned
                              ? 'bg-amber-400/20 text-amber-200 border border-amber-300/30'
                              : 'bg-blue-400/20 text-blue-200 border border-blue-300/30'
                          }`}
                        >
                          {owned ? <Crown size={10} /> : <UserPlus size={10} />}
                          {owned ? 'Owner' : 'Joined'}
                        </span>
                      </div>
                      <div className="text-xs text-slate-400 mt-1">
                        Owner: <span className="text-slate-300 font-semibold">{g.ownerName}</span>
                      </div>
                      <div className="text-xs text-slate-400 mt-2">
                        Code: <span className="font-mono text-purple-300 font-bold">{g.inviteCode}</span>
                      </div>
                      <div className="flex items-center gap-1 text-xs text-purple-300 mt-4 font-semibold">
                        {owned ? 'Manage' : 'Open'} <ChevronRight size={12} />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {showCreate && (
              <CreateGroupModal
                onClose={() => setShowCreate(false)}
                onCreated={(g) => {
                  setShowCreate(false);
                  setActiveGroupId(g.id);
                  refreshGroups();
                }}
              />
            )}

            {showJoinByCode && (
              <JoinByCodeModal
                onClose={() => setShowJoinByCode(false)}
                onResolved={(invite) => {
                  setShowJoinByCode(false);
                  void openInvite(invite);
                }}
              />
            )}
          </>
        ) : (
          <GroupDetail
            group={activeGroup}
            isOwner={activeGroup.ownerId === user.id}
            onBack={() => setActiveGroupId(null)}
            onDeleted={() => {
              setActiveGroupId(null);
              refreshGroups();
            }}
            onChanged={refreshGroups}
            onOpenSimulator={onOpenSimulator}
          />
        )}

        {pendingInvite && (
          <JoinPromptModal
            invite={pendingInvite}
            defaultName={user.displayName}
            busy={joinBusy}
            error={joinError}
            onConfirm={confirmJoin}
            onCancel={() => {
              setPendingInvite(null);
              setJoinError(null);
              clearInviteFromUrl();
            }}
          />
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

function GoogleSignInGate({ pendingGroupName }: { pendingGroupName?: string | null }) {
  const { signInWithGoogle, signOut } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function go() {
    setBusy(true);
    setError(null);
    // Popup first (it must open straight from the click); reCAPTCHA in parallel.
    const human = verifyHuman('LOGIN').then(
      () => null,
      (e: Error) => e
    );
    const result = await signInWithGoogle();
    const humanError = await human;
    setBusy(false);
    if (!result.ok) {
      setError(result.error ?? 'Sign-in failed');
    } else if (humanError) {
      await signOut();
      setError(humanError.message);
    }
  }

  return (
    <div className="bg-white/5 rounded-2xl border border-white/15 backdrop-blur-sm p-8 text-center shadow-2xl">
      <div className="w-12 h-12 mx-auto rounded-xl bg-gradient-to-br from-purple-400 to-blue-500 flex items-center justify-center shadow-lg mb-4">
        <Lock size={22} className="text-white" />
      </div>
      <h1 className="text-xl font-black text-transparent bg-clip-text bg-gradient-to-r from-purple-300 via-blue-300 to-white">
        {pendingGroupName ? 'Sign in to join this group' : 'Groups require a Google account'}
      </h1>
      <p className="text-sm text-slate-300 mt-2">
        {pendingGroupName ? (
          <>
            You've been invited to <span className="font-semibold text-white">"{pendingGroupName}"</span>. Sign in
            with Google to join — group membership stays with your account across devices.
          </>
        ) : (
          <>
            You're currently in as a guest. Groups and shared cases are saved to your Google account so they're
            available wherever you sign in. Sign in with Google to continue.
          </>
        )}
      </p>

      <button
        onClick={go}
        disabled={busy}
        className="mt-6 w-full flex items-center justify-center gap-3 bg-white hover:bg-slate-100 text-slate-800 rounded-lg py-2.5 px-4 text-sm font-bold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <GoogleLogo />
        {busy ? 'Signing in…' : 'Continue with Google'}
      </button>

      {error && <div className="mt-4 text-xs text-red-400">{error}</div>}

      <p className="mt-4 text-xs text-slate-500">
        You can keep exploring scenarios and the library as a guest — only the Group section needs Google.
      </p>
      <RecaptchaNotice className="mt-3" />
    </div>
  );
}

function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3c-1.6 4.6-6 8-11.3 8-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.2-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.6 16 18.9 13 24 13c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 10-2 13.6-5.3l-6.3-5.2C29.2 35 26.7 36 24 36c-5.2 0-9.7-3.4-11.3-8l-6.5 5C9.6 39.6 16.3 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.3-2.2 4.2-4 5.5l6.3 5.2C41.9 35.6 44 30.2 44 24c0-1.2-.1-2.4-.4-3.5z" />
    </svg>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

function ModalShell({
  children,
  onClose,
  maxWidth = 'max-w-md',
}: {
  children: React.ReactNode;
  onClose: () => void;
  maxWidth?: string;
}) {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className={`bg-gradient-to-br from-slate-800/95 to-slate-900/95 rounded-xl ${maxWidth} w-full p-6 shadow-2xl border border-white/20 max-h-[85vh] overflow-y-auto`}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

function CreateGroupModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (g: Group) => void;
}) {
  const { user } = useAuth();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!user) return;
    if (!name.trim()) {
      setError('Group needs a name.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await verifyHuman('CREATE_GROUP');
      const g = await createGroup(user.id, user.displayName, name.trim());
      onCreated(g);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <ModalShell onClose={onClose}>
      <div className="flex items-start justify-between mb-4">
        <h2 className="text-lg font-bold text-white">Create a Group</h2>
        <button onClick={onClose} className="text-slate-400 hover:text-slate-200 transition-colors">
          <X size={18} />
        </button>
      </div>
      <input
        type="text"
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={100}
        onKeyDown={(e) => e.key === 'Enter' && submit()}
        placeholder='e.g. "CA-1 Spring Block 2026"'
        className="w-full px-3 py-2.5 text-sm bg-white/10 border border-white/20 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:border-purple-400/50 focus:bg-white/15 transition-colors"
      />
      {error && <div className="mt-2 text-xs text-red-400">{error}</div>}
      <RecaptchaNotice className="mt-3" />
      <div className="mt-4 flex justify-end gap-2">
        <button
          onClick={onClose}
          className="px-4 py-2 text-sm text-slate-400 hover:text-slate-200 transition-colors font-medium"
        >
          Cancel
        </button>
        <button
          onClick={submit}
          disabled={busy}
          className="px-4 py-2 bg-gradient-to-r from-purple-500 to-blue-600 hover:from-purple-400 hover:to-blue-500 text-white text-sm font-bold rounded-lg disabled:opacity-50 transition-all shadow-lg shadow-purple-500/30"
        >
          Create
        </button>
      </div>
    </ModalShell>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

function JoinByCodeModal({
  onClose,
  onResolved,
}: {
  onClose: () => void;
  onResolved: (invite: InviteTarget) => void;
}) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    const c = code.trim().toUpperCase();
    if (!c) {
      setError('Enter an invite code.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await verifyHuman('INVITE_LOOKUP');
      const invite = await findGroupByInvite(c);
      if (!invite) {
        setError(`Code "${c}": No active group uses this code. It may be mistyped, its link may have been reset, or — for groups made before the latest update — the owner hasn't opened their Groups page since.`);
        return;
      }
      onResolved(invite);
    } catch (e) {
      setError(
        e instanceof InviteLookupBlockedError || e instanceof InviteRevokedError || e instanceof HumanCheckFailedError
          ? e.message
          : `Couldn't check that code — ${(e as Error).message}`
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <ModalShell onClose={onClose}>
      <div className="flex items-start justify-between mb-1">
        <h2 className="text-lg font-bold text-white flex items-center gap-2">
          <KeyRound size={16} /> Join with a code
        </h2>
        <button onClick={onClose} className="text-slate-400 hover:text-slate-200 transition-colors">
          <X size={18} />
        </button>
      </div>
      <p className="text-xs text-slate-400 mb-4">
        Enter the invite code your group leader shared with you.
      </p>
      <input
        type="text"
        autoFocus
        value={code}
        onChange={(e) => setCode(e.target.value.toUpperCase())}
        onKeyDown={(e) => e.key === 'Enter' && submit()}
        placeholder="e.g. 7F3A9C2DK"
        className="w-full px-3 py-2.5 text-sm bg-white/10 border border-white/20 rounded-lg text-white placeholder-slate-400 font-mono tracking-widest uppercase focus:outline-none focus:border-purple-400/50 focus:bg-white/15 transition-colors"
      />
      {error && <div className="mt-2 text-xs text-red-400">{error}</div>}
      <RecaptchaNotice className="mt-3" />
      <div className="mt-5 flex justify-end gap-2">
        <button
          onClick={onClose}
          className="px-4 py-2 text-sm text-slate-400 hover:text-slate-200 transition-colors font-medium"
        >
          Cancel
        </button>
        <button
          onClick={submit}
          disabled={busy || !code.trim()}
          className="px-4 py-2 bg-gradient-to-r from-purple-500 to-blue-600 hover:from-purple-400 hover:to-blue-500 text-white text-sm font-bold rounded-lg disabled:opacity-50 transition-all shadow-lg shadow-purple-500/30"
        >
          Continue
        </button>
      </div>
    </ModalShell>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

function GroupDetail({
  group,
  isOwner,
  onBack,
  onDeleted,
  onChanged,
  onOpenSimulator,
}: {
  group: Group;
  isOwner: boolean;
  onBack: () => void;
  onDeleted: () => void;
  onChanged: () => void;
  onOpenSimulator: () => void;
}) {
  const { user } = useAuth();
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [cases, setCases] = useState<CaseRecord[]>([]);
  const [customScenarios, setCustomScenarios] = useState<CustomScenario[]>([]);
  const [showInvite, setShowInvite] = useState(false);
  const [showAddCase, setShowAddCase] = useState(false);
  const [builder, setBuilder] = useState<null | {
    initial?: { scenario: CustomScenario; mode: 'edit' | 'duplicate' };
    startWith?: 'describe';
  }>(null);
  const [caseAttemptsModal, setCaseAttemptsModal] = useState<{ caseId: string } | null>(null);

  const refresh = useCallback(async () => {
    setMembers(await listMembers(group.id));
    setCases(await listCases(group.id));
    setCustomScenarios(await listGroupScenarios(group.id));
  }, [group.id]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Owner housekeeping: make sure the invite link works for everyone, and find
  // scenarios that only this browser has (saved while sharing failed). They
  // aren't uploaded automatically — one could have been deleted elsewhere.
  const [unshared, setUnshared] = useState<CustomScenario[]>([]);
  const [sharing, setSharing] = useState(false);
  useEffect(() => {
    if (!isOwner) return;
    void ensureInvite(group);
    let cancelled = false;
    listUnsharedGroupScenarios(group.id).then((list) => {
      if (!cancelled) setUnshared(list);
    });
    return () => {
      cancelled = true;
    };
  }, [isOwner, group]);

  return (
    <>
      <button
        onClick={onBack}
        className="flex items-center gap-1 text-xs text-slate-400 hover:text-white mb-3 transition-colors"
      >
        <ArrowLeft size={12} /> All groups
      </button>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
        <div>
          <h1 className="text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-purple-300 via-blue-300 to-white">
            {group.name}
          </h1>
          <div className="text-xs text-slate-400 mt-1">
            Invite code <span className="font-mono text-purple-300">{group.inviteCode}</span> · Owner{' '}
            <span className="text-slate-300">{group.ownerName}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setShowInvite(true)}
            className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold px-3 py-2 rounded-lg shadow-lg shadow-emerald-500/20 transition-all"
          >
            <UserPlus size={14} /> Invite
          </button>
          {isOwner && (
            <>
              <button
                onClick={() => setBuilder({})}
                className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold px-3 py-2 rounded-lg transition-all"
              >
                <Plus size={14} /> New Scenario
              </button>
              <button
                onClick={() => setBuilder({ startWith: 'describe' })}
                title="Describe a case in plain words and get a ready-to-edit scenario — free, no API key"
                className="flex items-center gap-1.5 bg-gradient-to-r from-blue-500 to-purple-600 hover:from-blue-400 hover:to-purple-500 text-white text-sm font-bold px-3 py-2 rounded-lg shadow-lg shadow-blue-500/30 transition-all"
              >
                <Sparkles size={14} /> Generate
              </button>
              <button
                onClick={async () => {
                  if (confirm(`Delete group "${group.name}"?`)) {
                    try {
                      await deleteGroup(group);
                      onDeleted();
                    } catch (e) {
                      alert((e as Error).message);
                    }
                  }
                }}
                className="flex items-center gap-1.5 border border-red-400/40 text-red-300 hover:bg-red-500/10 text-sm font-semibold px-3 py-2 rounded-lg transition-all"
              >
                <Trash2 size={14} /> Delete
              </button>
            </>
          )}
        </div>
      </div>

      {/* Members */}
      <Card title="Members" subtitle={`${members.length} ${members.length === 1 ? 'person' : 'people'}`}>
        {members.length === 0 ? (
          <p className="text-sm text-slate-400">No members yet — share the invite link.</p>
        ) : (
          <ul className="divide-y divide-white/10">
            {members.map((m) => {
              const isYou = !!user && m.userId === user.id;
              return (
                <li key={m.id} className="flex items-center justify-between py-2">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-400 to-purple-500 text-white flex items-center justify-center font-bold text-sm">
                      {m.displayName.slice(0, 1).toUpperCase()}
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-white flex items-center gap-1.5">
                        {m.displayName}
                        {isYou && (
                          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300 bg-emerald-400/15 border border-emerald-300/30 rounded-full px-1.5 py-0.5">
                            you
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400 capitalize">
                        {m.role}
                        {!m.userId && ' · guest'}
                      </div>
                    </div>
                  </div>
                  <div className="text-xs text-slate-500">
                    joined {new Date(m.joinedAt).toLocaleDateString()}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {/* Custom scenarios */}
      <Card
        title="Scenarios"
        subtitle={`${customScenarios.length} custom ${customScenarios.length === 1 ? 'scenario' : 'scenarios'} in this group`}
        action={
          isOwner && (
            <button
              onClick={() => setBuilder({})}
              className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition-all"
            >
              <Plus size={12} /> New scenario
            </button>
          )
        }
      >
        {isOwner && unshared.length > 0 && (
          <div className="mb-3 rounded-lg border border-amber-400/40 bg-amber-500/10 p-3 text-xs text-amber-100" role="status">
            <div className="font-semibold">
              {unshared.length} {unshared.length === 1 ? 'scenario is' : 'scenarios are'} only on this device — members can't see{' '}
              {unshared.length === 1 ? 'it' : 'them'}.
            </div>
            <p className="mt-1 text-amber-200/80">{unshared.map((u) => u.name || 'Untitled').join(', ')}</p>
            <div className="mt-2 flex gap-3">
              <button
                disabled={sharing}
                onClick={async () => {
                  setSharing(true);
                  await shareLocalGroupScenarios(group.id, unshared.map((u) => u.id));
                  setUnshared(await listUnsharedGroupScenarios(group.id));
                  setSharing(false);
                  refresh();
                }}
                className="font-semibold text-emerald-300 hover:text-emerald-200 disabled:opacity-50"
              >
                {sharing ? 'Sharing…' : 'Share with the group'}
              </button>
              <button
                disabled={sharing}
                onClick={() => {
                  if (!confirm('Remove these scenarios from this device? They are not on the server.')) return;
                  discardLocalGroupScenarios(group.id, unshared.map((u) => u.id));
                  setUnshared([]);
                }}
                className="font-semibold text-slate-300 hover:text-white disabled:opacity-50"
              >
                Discard
              </button>
            </div>
          </div>
        )}
        {customScenarios.length === 0 ? (
          <p className="text-sm text-slate-400">
            {isOwner
              ? 'No custom scenarios yet. Build one from scratch or adapt a library case, then attach it to a case below.'
              : 'Your group leader hasn\u2019t built any custom scenarios yet.'}
          </p>
        ) : (
          <ul className="divide-y divide-white/10">
            {customScenarios.map((s) => {
              const events = s.scriptedEvents?.length ?? 0;
              return (
                <li key={s.id} className="flex items-center gap-3 py-2.5">
                  <span className="w-1 self-stretch rounded-full" style={{ backgroundColor: CHANNELS[s.category]?.color ?? CHANNELS.routine.color }} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-white">{s.name}</div>
                    <div className="truncate text-xs text-slate-400">
                      {CATEGORY_LABELS[s.category] ?? s.category} · <span className="capitalize">{s.difficulty}</span> · {events}{' '}
                      {events === 1 ? 'event' : 'events'} · {s.patientInfo.age}y, {s.patientInfo.procedure}
                    </div>
                  </div>
                  {isOwner && (
                    <div className="flex flex-shrink-0 items-center gap-1">
                      <button
                        onClick={() => setBuilder({ initial: { scenario: s, mode: 'edit' } })}
                        className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-indigo-200 hover:bg-white/10"
                      >
                        <Pencil size={12} /> Edit
                      </button>
                      <button
                        onClick={() => setBuilder({ initial: { scenario: s, mode: 'duplicate' } })}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
                        title="Duplicate"
                        aria-label={`Duplicate ${s.name}`}
                      >
                        <Copy size={13} />
                      </button>
                      <button
                        onClick={async () => {
                          if (confirm(`Delete scenario "${s.name}"? Cases that use it will no longer run.`)) {
                            await deleteCustomScenario(s.id, group.id);
                            refresh();
                          }
                        }}
                        className="rounded-md p-1.5 text-slate-500 hover:bg-red-500/10 hover:text-red-400"
                        title="Delete"
                        aria-label={`Delete ${s.name}`}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {/* Cases */}
      <Card
        title="Cases"
        subtitle={`${cases.length} ${cases.length === 1 ? 'case' : 'cases'} prepared`}
        action={
          isOwner && (
            <button
              onClick={() => setShowAddCase(true)}
              className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition-all"
            >
              <Plus size={12} /> Add case
            </button>
          )
        }
      >
        {cases.length === 0 ? (
          <p className="text-sm text-slate-400">
            No cases yet. {isOwner ? 'Add one — pick a scenario and (optionally) a regional technique.' : 'Your group leader hasn\u2019t added any cases yet.'}
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {cases.map((c) => (
              <CaseCard
                key={c.id}
                caseRec={c}
                isOwner={isOwner}
                groupId={group.id}
                customScenarios={customScenarios}
                onDelete={async () => {
                  if (confirm(`Delete case "${c.title}"?`)) {
                    await deleteCase(c.id, group.id);
                    refresh();
                  }
                }}
                onOpen={onOpenSimulator}
                onShowAttempts={(caseId) => setCaseAttemptsModal({ caseId })}
              />
            ))}
          </div>
        )}
      </Card>

      {showInvite && <InviteModal group={group} isOwner={isOwner} onChanged={onChanged} onClose={() => setShowInvite(false)} />}
      {showAddCase && (
        <AddCaseModal
          groupId={group.id}
          customScenarios={customScenarios}
          onClose={() => setShowAddCase(false)}
          onCreated={() => {
            setShowAddCase(false);
            refresh();
          }}
        />
      )}
      {builder && (
        <ScenarioBuilder
          groupId={group.id}
          groupName={group.name}
          userId={group.ownerId}
          initial={builder.initial}
          startWith={builder.startWith}
          onSave={() => {
            setBuilder(null);
            refresh();
          }}
          onClose={() => setBuilder(null)}
        />
      )}
      {caseAttemptsModal && (
        <CaseAttemptsModal
          groupId={group.id}
          caseId={caseAttemptsModal.caseId}
          onClose={() => setCaseAttemptsModal(null)}
        />
      )}
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

function Card({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-white/5 rounded-xl border border-white/15 backdrop-blur-sm p-4 mb-4">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h2 className="font-bold text-white">{title}</h2>
          {subtitle && <div className="text-xs text-slate-400">{subtitle}</div>}
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

function InviteModal({
  group: initialGroup,
  isOwner,
  onChanged,
  onClose,
}: {
  group: Group;
  isOwner: boolean;
  onChanged: () => void;
  onClose: () => void;
}) {
  const [group, setGroup] = useState(initialGroup);
  const [copied, setCopied] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);
  const [status, setStatus] = useState<'active' | 'inactive' | 'taken' | 'unknown' | null>(null);
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const url = buildInviteUrl(group.inviteCode);

  async function reset() {
    if (!confirm('Reset the invite link? The current link and code stop working immediately. People already in the group stay in it.')) return;
    setResetting(true);
    setResetError(null);
    try {
      const next = await resetInviteCode(group);
      setGroup(next);
      setStatus('active');
      onChanged();
    } catch (e) {
      setResetError((e as Error).message);
    } finally {
      setResetting(false);
    }
  }

  // Is the link usable by other people yet? (It isn't until the invite
  // document exists, which needs the current Firestore rules.)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (isOwner) await ensureInvite(group);
      const s = await inviteStatus(group);
      if (!cancelled) setStatus(s);
    })();
    return () => {
      cancelled = true;
    };
  }, [group, isOwner]);

  return (
    <ModalShell onClose={onClose} maxWidth="max-w-lg">
      <div className="flex items-start justify-between mb-3">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Link2 size={16} /> Invite to {group.name}
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Anyone who opens this link is asked for their name, then dropped straight into the
            group. Share it with as many trainees as you like.
          </p>
        </div>
        <button onClick={onClose} className="text-slate-400 hover:text-slate-200 transition-colors">
          <X size={18} />
        </button>
      </div>

      {status === 'taken' && (
        <div role="alert" className="mt-3 rounded-lg border border-red-400/40 bg-red-500/10 p-3 text-xs text-red-100">
          <div className="font-semibold">This code now belongs to a different group.</div>
          <p className="mt-1 text-red-200/80">
            {isOwner
              ? 'People using this link would land in the wrong group. Use "Reset invite link" below to get a new one.'
              : 'Ask the group owner to reset the invite link.'}
          </p>
        </div>
      )}
      {status === 'inactive' && (
        <div role="alert" className="mt-3 rounded-lg border border-amber-400/40 bg-amber-500/10 p-3 text-xs text-amber-100">
          <div className="font-semibold">This link doesn't work for other people yet.</div>
          <p className="mt-1 text-amber-200/80">
            {isOwner
              ? 'The updated Firestore security rules need to be deployed (README → "Groups, invites and Firestore rules"). Once they are, reopen this dialog — the link activates automatically.'
              : 'Ask the group owner to open their Groups page once so the link activates.'}
          </p>
        </div>
      )}

      <div className="mt-3">
        <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Invite link</label>
        <div className="mt-1 flex gap-2">
          <input
            readOnly
            value={url}
            onFocus={(e) => e.currentTarget.select()}
            className="flex-1 min-w-0 px-3 py-2 text-sm bg-white/10 border border-white/20 rounded-lg text-slate-200 font-mono"
          />
          <button
            onClick={async () => {
              await navigator.clipboard.writeText(url);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
            className="flex items-center gap-1 px-3 py-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold rounded-lg transition-all shrink-0"
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>

      <div className="mt-4 rounded-lg border border-white/15 bg-white/5 p-3 text-xs text-slate-300">
        <div className="font-semibold mb-1 flex items-center gap-1.5 text-slate-200">
          <Clipboard size={12} /> No link? Share the code
        </div>
        <p className="text-slate-400 mb-2">
          Trainees enter this on the Groups page using <span className="text-slate-200 font-semibold">Join with a code</span>.
        </p>
        <div className="flex items-center justify-between gap-2">
          <div className="font-mono text-base text-purple-300 tracking-widest">{group.inviteCode}</div>
          <button
            onClick={async () => {
              await navigator.clipboard.writeText(group.inviteCode);
              setCodeCopied(true);
              setTimeout(() => setCodeCopied(false), 1500);
            }}
            className="text-xs text-blue-300 hover:text-blue-200 font-semibold"
          >
            {codeCopied ? 'Copied' : 'Copy code'}
          </button>
        </div>
      </div>

      {isOwner && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-slate-400">Link shared somewhere it shouldn't be?</span>
          <button
            onClick={reset}
            disabled={resetting}
            className="font-semibold text-red-300 hover:text-red-200 disabled:opacity-50"
          >
            {resetting ? 'Resetting…' : 'Reset invite link'}
          </button>
          {resetError && (
            <div role="alert" className="w-full text-red-300">
              {resetError}
            </div>
          )}
        </div>
      )}
    </ModalShell>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

function JoinPromptModal({
  invite,
  defaultName,
  busy,
  error,
  onConfirm,
  onCancel,
}: {
  invite: InviteTarget;
  defaultName: string;
  busy: boolean;
  error: string | null;
  onConfirm: (name: string) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(defaultName.slice(0, 100));
  return (
    <ModalShell onClose={onCancel}>
      <div className="flex items-start justify-between mb-3">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <UserPlus size={16} /> Join "{invite.groupName}"
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Run by <span className="text-slate-200">{invite.ownerName}</span>. Enter the name you'd like to appear
            under in the group roster.
          </p>
        </div>
        <button onClick={onCancel} className="text-slate-400 hover:text-slate-200 transition-colors">
          <X size={18} />
        </button>
      </div>

      <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Your name</label>
      <input
        autoFocus
        type="text"
        value={name}
        maxLength={100}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && name.trim() && !busy) onConfirm(name);
        }}
        placeholder="e.g. Jane Doe"
        className="mt-1 w-full px-3 py-2.5 text-sm bg-white/10 border border-white/20 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:border-purple-400/50 focus:bg-white/15 transition-colors"
      />

      {error && (
        <div role="alert" className="mt-3 text-xs text-red-300">
          {error}
        </div>
      )}
      <RecaptchaNotice className="mt-3" />

      <div className="mt-5 flex gap-2 justify-end">
        <button
          onClick={onCancel}
          className="px-4 py-2 text-sm font-medium text-slate-400 hover:text-slate-200 transition-colors"
        >
          Cancel
        </button>
        <button
          onClick={() => onConfirm(name)}
          disabled={!name.trim() || busy}
          className="px-4 py-2 text-sm font-bold text-white bg-gradient-to-r from-purple-500 to-blue-600 hover:from-purple-400 hover:to-blue-500 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg shadow-lg shadow-purple-500/30 transition-all"
        >
          {busy ? 'Joining…' : 'Join group'}
        </button>
      </div>
    </ModalShell>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

function AddCaseModal({
  groupId,
  onClose,
  onCreated,
  customScenarios = [],
}: {
  groupId: string;
  onClose: () => void;
  onCreated: () => void;
  customScenarios?: CustomScenario[];
}) {
  const [title, setTitle] = useState('');
  const [scenarioId, setScenarioId] = useState(SCENARIOS[0]?.id ?? '');
  const [regionalId, setRegionalId] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!title.trim() || !scenarioId) return;
    setBusy(true);
    setError(null);
    try {
      await createCase({
        groupId,
        scenarioId,
        title: title.trim(),
        regionalTechniqueId: regionalId || null,
        notes: notes.trim(),
      });
      onCreated();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const selectClass =
    'w-full px-3 py-2 text-sm bg-slate-800 border border-white/20 rounded-lg text-white focus:outline-none focus:border-purple-400/50';

  return (
    <ModalShell onClose={onClose} maxWidth="max-w-lg">
      <div className="flex items-start justify-between mb-3">
        <h2 className="text-lg font-bold text-white">Add a case</h2>
        <button onClick={onClose} className="text-slate-400 hover:text-slate-200 transition-colors">
          <X size={18} />
        </button>
      </div>

      <Field label="Title">
        <input
          type="text"
          value={title}
          maxLength={200}
          onChange={(e) => setTitle(e.target.value)}
          placeholder='e.g. "Hip arthroplasty under spinal"'
          className="w-full px-3 py-2 text-sm bg-white/10 border border-white/20 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:border-purple-400/50 focus:bg-white/15"
        />
      </Field>

      <Field label="Clinical scenario">
        <select value={scenarioId} onChange={(e) => setScenarioId(e.target.value)} className={selectClass}>
          <optgroup label="Built-in scenarios">
            {SCENARIOS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} — {s.difficulty}
              </option>
            ))}
          </optgroup>
          {customScenarios.length > 0 && (
            <optgroup label="Custom scenarios">
              {customScenarios.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} — {s.difficulty} (Custom)
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </Field>

      <Field label="Regional anesthesia (optional)">
        <select value={regionalId} onChange={(e) => setRegionalId(e.target.value)} className={selectClass}>
          <option value="">— None —</option>
          <optgroup label="Neuraxial">
            {REGIONAL_TECHNIQUES.filter((r) => r.category === 'neuraxial').map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </optgroup>
          <optgroup label="Upper limb">
            {REGIONAL_TECHNIQUES.filter((r) => r.category === 'upper_limb').map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </optgroup>
          <optgroup label="Lower limb">
            {REGIONAL_TECHNIQUES.filter((r) => r.category === 'lower_limb').map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </optgroup>
          <optgroup label="Truncal / abdominal">
            {REGIONAL_TECHNIQUES.filter((r) => r.category === 'truncal').map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </optgroup>
          <optgroup label="Head & neck">
            {REGIONAL_TECHNIQUES.filter((r) => r.category === 'head_neck').map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </optgroup>
        </select>
      </Field>

      <Field label="Notes (optional)">
        <textarea
          value={notes}
          maxLength={5000}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          placeholder="Any extra context for the trainee — patient factors, learning objectives…"
          className="w-full px-3 py-2 text-sm bg-white/10 border border-white/20 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:border-purple-400/50 focus:bg-white/15"
        />
      </Field>

      {error && (
        <div role="alert" className="mt-3 text-xs text-red-300">
          {error}
        </div>
      )}

      <div className="mt-4 flex justify-end gap-2">
        <button
          onClick={onClose}
          className="px-3 py-1.5 text-sm text-slate-400 hover:text-slate-200 transition-colors"
        >
          Cancel
        </button>
        <button
          onClick={submit}
          disabled={busy || !title.trim()}
          className="px-4 py-1.5 bg-gradient-to-r from-purple-500 to-blue-600 hover:from-purple-400 hover:to-blue-500 text-white text-sm font-semibold rounded-lg disabled:opacity-50 transition-all"
        >
          Create case
        </button>
      </div>
    </ModalShell>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mb-3">
      <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">
        {label}
      </label>
      {children}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

function CaseCard({
  caseRec,
  isOwner,
  onDelete,
  onOpen,
  groupId,
  onShowAttempts,
  customScenarios,
}: {
  caseRec: CaseRecord;
  isOwner: boolean;
  onDelete: () => void;
  onOpen: () => void;
  groupId: string;
  onShowAttempts: (caseId: string) => void;
  customScenarios: CustomScenario[];
}) {
  const custom = customScenarios.find((s) => s.id === caseRec.scenarioId);
  const scenario = SCENARIOS.find((s) => s.id === caseRec.scenarioId) ?? (custom ? customScenarioToRuntime(custom) : undefined);
  const regional = caseRec.regionalTechniqueId
    ? REGIONAL_TECHNIQUES.find((r) => r.id === caseRec.regionalTechniqueId)
    : null;
  const { startSimulation } = useSim();

  return (
    <div className="rounded-lg border border-white/15 bg-white/5 p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="font-bold text-white truncate">{caseRec.title}</div>
          <div className="text-xs text-slate-400">
            {scenario?.name ?? 'Unknown scenario'} · {scenario?.difficulty ?? '?'}
          </div>
        </div>
        {isOwner && (
          <button onClick={onDelete} className="text-slate-500 hover:text-red-400 transition-colors">
            <Trash2 size={14} />
          </button>
        )}
      </div>
      {regional && (
        <div className="mt-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-fuchsia-400/15 border border-fuchsia-300/30 text-fuchsia-200 text-xs">
          {regional.name}
        </div>
      )}
      {caseRec.notes && <p className="mt-2 text-xs text-slate-300 line-clamp-3">{caseRec.notes}</p>}
      <div className="mt-3 flex justify-end gap-3">
        {isOwner && (
          <button
            onClick={() => onShowAttempts(caseRec.id)}
            className="text-xs font-semibold text-purple-300 hover:text-purple-200"
          >
            Attempts
          </button>
        )}
        <button
          onClick={() => {
            if (scenario) {
              startSimulation(scenario, { groupId, caseId: caseRec.id });
              onOpen();
            }
          }}
          disabled={!scenario}
          className="text-xs font-semibold text-blue-300 hover:text-blue-200 disabled:opacity-50"
        >
          Run case →
        </button>
      </div>
    </div>
  );
}
