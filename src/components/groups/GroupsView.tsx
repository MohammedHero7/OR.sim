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
  Brain,
} from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { CustomScenario } from '../../types';
import {
  Group,
  GroupMember,
  CaseRecord,
  listGroups,
  createGroup,
  deleteGroup,
  listMembers,
  listCases,
  createCase,
  deleteCase,
  buildInviteUrl,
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
import AIScenarioGenerator from './AIScenarioGenerator';
import { listGroupScenarios } from '../../lib/customScenarios';

export default function GroupsView({ onOpenSimulator }: { onOpenSimulator: () => void }) {
  const { user } = useAuth();
  const [groups, setGroups] = useState<Group[]>([]);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [autoJoinNote, setAutoJoinNote] = useState<string | null>(null);
  const [pendingInvite, setPendingInvite] = useState<Group | null>(null);

  const refreshGroups = useCallback(async () => {
    if (!user) return;
    const my = await listGroups(user.id);
    // Also include any group I joined as a student.
    setGroups(my);
  }, [user]);

  useEffect(() => {
    refreshGroups();
  }, [refreshGroups]);

  // Detect invite URL and surface a name-prompt modal — the joiner always
  // chooses their own display name; the leader cannot pre-fill it.
  useEffect(() => {
    if (!user) return;
    const { code } = readInviteFromUrl();
    if (!code) return;
    (async () => {
      const g = await findGroupByInvite(code);
      if (!g) {
        setAutoJoinNote(`Invite code "${code}" not found.`);
        clearInviteFromUrl();
        return;
      }
      setPendingInvite(g);
    })();
  }, [user]);

  const confirmJoin = useCallback(async (displayName: string) => {
    if (!user || !pendingInvite) return;
    const name = displayName.trim() || user.displayName;
    // Always give guests a fresh per-join id so multiple students from the same
    // browser/session don't collide on the same member doc.
    const userId = user.guest ? null : user.id;
    await joinGroup(pendingInvite.id, name, userId);
    setActiveGroupId(pendingInvite.id);
    setAutoJoinNote(`Joined "${pendingInvite.name}" as ${name}.`);
    setPendingInvite(null);
    clearInviteFromUrl();
    refreshGroups();
  }, [user, pendingInvite, refreshGroups]);

  if (!user) return null;

  const activeGroup = groups.find((g) => g.id === activeGroupId);

  return (
    <div className="h-full overflow-y-auto bg-gradient-to-br from-blue-950 via-slate-900 to-slate-950">
      {/* Animated background effects */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl animate-pulse" />
        <div className="absolute -bottom-32 right-1/4 w-96 h-96 bg-purple-500/10 rounded-full blur-3xl animate-pulse" />
      </div>

      <div className="relative z-10 max-w-6xl mx-auto px-6 py-8">
        {!activeGroup ? (
          <>
            <div className="flex items-center justify-between mb-8">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-400 to-blue-500 flex items-center justify-center shadow-lg">
                  <Users size={22} className="text-white" />
                </div>
                <div>
                  <h1 className="text-3xl font-black text-transparent bg-clip-text bg-gradient-to-r from-purple-300 via-blue-300 to-white">Groups & Cases</h1>
                  <p className="text-xs text-slate-400 mt-0.5">Organize scenarios and track student progress</p>
                </div>
              </div>
              <button
                onClick={() => setShowCreate(true)}
                className="flex items-center gap-2 bg-gradient-to-r from-purple-500 to-blue-600 hover:from-purple-400 hover:to-blue-500 text-white text-sm font-bold px-4 py-2.5 rounded-lg shadow-lg shadow-purple-500/30 transition-all transform hover:scale-105"
              >
                <Plus size={16} /> New Group
              </button>
            </div>

            {autoJoinNote && (
              <div className="mb-6 rounded-xl border border-emerald-400/50 bg-emerald-500/20 backdrop-blur-sm px-4 py-3 text-sm text-emerald-200">
                ✓ {autoJoinNote}
              </div>
            )}

            <p className="text-sm text-slate-300 mb-8">
              Create a group to organize scenarios for your trainees, share an invite link,
              and track which cases each student is working through.
            </p>

            {groups.length === 0 ? (
              <div className="bg-white/5 rounded-xl border border-white/20 backdrop-blur-sm p-12 text-center">
                <Users size={32} className="mx-auto text-slate-400 mb-3" />
                <p className="text-sm text-slate-300">
                  No groups yet. Create one to get started.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {groups.map((g) => (
                  <button
                    key={g.id}
                    onClick={() => setActiveGroupId(g.id)}
                    className="text-left bg-gradient-to-br from-white/10 to-white/5 rounded-xl border border-white/20 hover:border-purple-400/50 hover:bg-white/15 shadow-lg hover:shadow-purple-500/20 transition-all transform hover:scale-105 p-5"
                  >
                    <div className="font-bold text-white text-lg">{g.name}</div>
                    <div className="text-xs text-slate-400 mt-1">
                      Owner: <span className="text-slate-300 font-semibold">{g.ownerName}</span>
                    </div>
                    <div className="text-xs text-slate-400 mt-2">
                      Code: <span className="font-mono text-purple-300 font-bold">{g.inviteCode}</span>
                    </div>
                    <div className="flex items-center gap-1 text-xs text-purple-300 mt-4 font-semibold hover:text-purple-200">
                      Manage <ChevronRight size={12} />
                    </div>
                  </button>
                ))}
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
            onOpenSimulator={onOpenSimulator}
          />
        )}

        {pendingInvite && (
          <JoinPromptModal
            group={pendingInvite}
            defaultName=""
            onConfirm={confirmJoin}
            onCancel={() => {
              setPendingInvite(null);
              clearInviteFromUrl();
            }}
          />
        )}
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
      const g = await createGroup(user.id, user.displayName, name.trim());
      onCreated(g);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-gradient-to-br from-slate-800/95 to-slate-900/95 rounded-xl max-w-md w-full p-6 shadow-2xl border border-white/20"
        onClick={(e) => e.stopPropagation()}
      >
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
          onKeyDown={(e) => e.key === 'Enter' && submit()}
          placeholder='e.g. "CA-1 Spring Block 2026"'
          className="w-full px-3 py-2.5 text-sm bg-white/10 border border-white/20 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:border-purple-400/50 focus:bg-white/15 transition-colors"
        />
        {error && <div className="mt-2 text-xs text-red-400">{error}</div>}
        <div className="mt-5 flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 text-sm text-slate-400 hover:text-slate-200 transition-colors font-medium">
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
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

function GroupDetail({
  group,
  isOwner,
  onBack,
  onDeleted,
  onOpenSimulator,
}: {
  group: Group;
  isOwner: boolean;
  onBack: () => void;
  onDeleted: () => void;
  onOpenSimulator: () => void;
}) {
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [cases, setCases] = useState<CaseRecord[]>([]);
  const [customScenarios, setCustomScenarios] = useState<CustomScenario[]>([]);
  const [showInvite, setShowInvite] = useState(false);
  const [showAddCase, setShowAddCase] = useState(false);
  const [showScenarioBuilder, setShowScenarioBuilder] = useState(false);
  const [showAIGenerator, setShowAIGenerator] = useState(false);
  const [caseAttemptsModal, setCaseAttemptsModal] = useState<{ caseId: string } | null>(null);

  const refresh = useCallback(async () => {
    setMembers(await listMembers(group.id));
    setCases(await listCases(group.id));
    setCustomScenarios(await listGroupScenarios(group.id));
  }, [group.id]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return (
    <>
      <button
        onClick={onBack}
        className="flex items-center gap-1 text-xs text-gray-500 hover:text-gray-800 mb-2"
      >
        <ArrowLeft size={12} /> All groups
      </button>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">{group.name}</h1>
          <div className="text-xs text-gray-500">
            Invite code <span className="font-mono">{group.inviteCode}</span> · Owner {group.ownerName}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setShowInvite(true)}
            className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold px-3 py-2 rounded-lg"
          >
            <UserPlus size={14} /> Invite
          </button>
          {isOwner && (
            <>
              <button
                onClick={() => setShowScenarioBuilder(true)}
                className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold px-3 py-2 rounded-lg"
              >
                <Plus size={14} /> New Scenario
              </button>
              <button
                onClick={() => setShowAIGenerator(true)}
                className="flex items-center gap-1.5 bg-gradient-to-r from-blue-500 to-purple-600 hover:from-blue-400 hover:to-purple-500 text-white text-sm font-bold px-3 py-2 rounded-lg shadow-lg shadow-blue-500/30"
              >
                <Brain size={14} /> AI Generate
              </button>
              <button
                onClick={async () => {
                  if (confirm(`Delete group "${group.name}"?`)) {
                    await deleteGroup(group.id);
                    onDeleted();
                  }
                }}
                className="flex items-center gap-1.5 border border-red-300 text-red-700 hover:bg-red-50 text-sm font-semibold px-3 py-2 rounded-lg"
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
          <p className="text-sm text-gray-500">No members yet — share the invite link.</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {members.map((m) => (
              <li key={m.id} className="flex items-center justify-between py-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-sm">
                    {m.displayName.slice(0, 1).toUpperCase()}
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-gray-800">{m.displayName}</div>
                    <div className="text-xs text-gray-500 capitalize">
                      {m.role}
                      {!m.userId && ' · guest'}
                    </div>
                  </div>
                </div>
                <div className="text-xs text-gray-400">
                  joined {new Date(m.joinedAt).toLocaleDateString()}
                </div>
              </li>
            ))}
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
              className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold px-3 py-1.5 rounded-lg"
            >
              <Plus size={12} /> Add case
            </button>
          )
        }
      >
        {cases.length === 0 ? (
          <p className="text-sm text-gray-500">
            No cases yet. Add one — pick a scenario and (optionally) a regional technique.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {cases.map((c) => (
              <CaseCard
                key={c.id}
                caseRec={c}
                isOwner={isOwner}
                groupId={group.id}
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

      {showInvite && <InviteModal group={group} onClose={() => setShowInvite(false)} />}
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
      {showScenarioBuilder && (
        <ScenarioBuilder
          groupId={group.id}
          userId={group.ownerId}
          onSave={() => {
            setShowScenarioBuilder(false);
            refresh();
          }}
          onClose={() => setShowScenarioBuilder(false)}
        />
      )}
      {caseAttemptsModal && (
        <CaseAttemptsModal
          groupId={group.id}
          caseId={caseAttemptsModal.caseId}
          onClose={() => setCaseAttemptsModal(null)}
        />
      )}
      {showAIGenerator && (
        <AIScenarioGenerator
          groupId={group.id}
          onScenarioGenerated={() => refresh()}
          onClose={() => setShowAIGenerator(false)}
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
    <div className="bg-white rounded-lg border border-gray-200 p-4 mb-4">
      <div className="flex items-center justify-between mb-2">
        <div>
          <h2 className="font-bold text-gray-900">{title}</h2>
          {subtitle && <div className="text-xs text-gray-500">{subtitle}</div>}
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

function InviteModal({ group, onClose }: { group: Group; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);
  const url = buildInviteUrl(group.inviteCode);

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-white rounded-xl max-w-lg w-full p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between mb-3">
          <div>
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Link2 size={16} /> Invite to {group.name}
            </h2>
            <p className="text-xs text-gray-500 mt-1">
              Share this link with as many students as you like — each one will be
              asked to enter their own name when they join.
            </p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-700">
            <X size={18} />
          </button>
        </div>

        <div className="mt-3">
          <label className="text-xs font-semibold text-gray-600 uppercase tracking-wider">
            Invite URL
          </label>
          <div className="mt-1 flex gap-2">
            <input
              readOnly
              value={url}
              className="flex-1 px-3 py-2 text-sm border border-gray-300 rounded-lg bg-gray-50 font-mono"
            />
            <button
              onClick={async () => {
                await navigator.clipboard.writeText(url);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
              className="flex items-center gap-1 px-3 py-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold rounded-lg"
            >
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>

        <div className="mt-4 rounded-lg border border-gray-200 bg-gray-50 p-3 text-xs text-gray-600">
          <div className="font-semibold mb-1 flex items-center gap-1.5">
            <Clipboard size={12} /> Or share the code directly
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="font-mono text-base text-gray-900">{group.inviteCode}</div>
            <button
              onClick={async () => {
                await navigator.clipboard.writeText(group.inviteCode);
                setCodeCopied(true);
                setTimeout(() => setCodeCopied(false), 1500);
              }}
              className="text-xs text-blue-600 hover:text-blue-700 font-semibold"
            >
              {codeCopied ? 'Copied' : 'Copy code'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

function JoinPromptModal({
  group,
  defaultName,
  onConfirm,
  onCancel,
}: {
  group: Group;
  defaultName: string;
  onConfirm: (name: string) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(defaultName);
  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl max-w-md w-full p-5 shadow-2xl">
        <div className="flex items-start justify-between mb-3">
          <div>
            <h2 className="text-lg font-bold flex items-center gap-2">
              <UserPlus size={16} /> Join "{group.name}"
            </h2>
            <p className="text-xs text-gray-500 mt-1">
              Enter the name you'd like to appear under in the group roster.
            </p>
          </div>
          <button onClick={onCancel} className="text-gray-400 hover:text-gray-700">
            <X size={18} />
          </button>
        </div>

        <label className="text-xs font-semibold text-gray-600 uppercase tracking-wider">
          Your name
        </label>
        <input
          autoFocus
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && name.trim()) onConfirm(name); }}
          placeholder="e.g. Jane Doe"
          className="mt-1 w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:border-blue-400"
        />

        <div className="mt-4 flex gap-2 justify-end">
          <button
            onClick={onCancel}
            className="px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-100 rounded-lg"
          >
            Cancel
          </button>
          <button
            onClick={() => onConfirm(name)}
            disabled={!name.trim()}
            className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:bg-gray-300 disabled:cursor-not-allowed rounded-lg"
          >
            Join group
          </button>
        </div>
      </div>
    </div>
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

  async function submit() {
    if (!title.trim() || !scenarioId) return;
    setBusy(true);
    try {
      await createCase({
        groupId,
        scenarioId,
        title: title.trim(),
        regionalTechniqueId: regionalId || null,
        notes: notes.trim(),
      });
      onCreated();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-white rounded-xl max-w-lg w-full p-5 shadow-2xl max-h-[85vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between mb-3">
          <h2 className="text-lg font-bold">Add a case</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-700">
            <X size={18} />
          </button>
        </div>

        <Field label="Title">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder='e.g. "Hip arthroplasty under spinal"'
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:border-blue-400"
          />
        </Field>

        <Field label="Clinical scenario">
          <select
            value={scenarioId}
            onChange={(e) => setScenarioId(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:border-blue-400 bg-white"
          >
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
          <select
            value={regionalId}
            onChange={(e) => setRegionalId(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:border-blue-400 bg-white"
          >
            <option value="">— None —</option>
            <optgroup label="Neuraxial">
              {REGIONAL_TECHNIQUES.filter((r) => r.category === 'neuraxial').map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </optgroup>
            <optgroup label="Upper limb">
              {REGIONAL_TECHNIQUES.filter((r) => r.category === 'upper_limb').map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </optgroup>
            <optgroup label="Lower limb">
              {REGIONAL_TECHNIQUES.filter((r) => r.category === 'lower_limb').map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </optgroup>
            <optgroup label="Truncal / abdominal">
              {REGIONAL_TECHNIQUES.filter((r) => r.category === 'truncal').map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </optgroup>
            <optgroup label="Head & neck">
              {REGIONAL_TECHNIQUES.filter((r) => r.category === 'head_neck').map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </optgroup>
          </select>
        </Field>

        <Field label="Notes (optional)">
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            placeholder="Any extra context for the trainee — patient factors, learning objectives…"
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:border-blue-400"
          />
        </Field>

        <div className="mt-4 flex justify-end gap-2">
          <button onClick={onClose} className="px-3 py-1.5 text-sm text-gray-600 hover:text-gray-800">
            Cancel
          </button>
          <button
            onClick={submit}
            disabled={busy || !title.trim()}
            className="px-4 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold rounded-lg disabled:opacity-50"
          >
            Create case
          </button>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mb-3">
      <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-1">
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
}: {
  caseRec: CaseRecord;
  isOwner: boolean;
  onDelete: () => void;
  onOpen: () => void;
  groupId: string;
  onShowAttempts: (caseId: string) => void;
}) {
  const scenario = SCENARIOS.find((s) => s.id === caseRec.scenarioId);
  const regional = caseRec.regionalTechniqueId
    ? REGIONAL_TECHNIQUES.find((r) => r.id === caseRec.regionalTechniqueId)
    : null;
  const { startSimulation, setActiveGroupCase } = useSim();

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="font-bold text-gray-900 truncate">{caseRec.title}</div>
          <div className="text-xs text-gray-500">
            {scenario?.name ?? 'Unknown scenario'} · {scenario?.difficulty ?? '?'}
          </div>
        </div>
        {isOwner && (
          <button onClick={onDelete} className="text-gray-400 hover:text-red-600">
            <Trash2 size={14} />
          </button>
        )}
      </div>
      {regional && (
        <div className="mt-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-fuchsia-50 border border-fuchsia-200 text-fuchsia-700 text-xs">
          {regional.name}
        </div>
      )}
      {caseRec.notes && (
        <p className="mt-2 text-xs text-gray-600 line-clamp-3">{caseRec.notes}</p>
      )}
      <div className="mt-3 flex justify-end gap-2">
        {isOwner && (
          <button
            onClick={() => onShowAttempts(caseRec.id)}
            className="text-xs font-semibold text-purple-700 hover:text-purple-900"
          >
            Attempts
          </button>
        )}
        <button
          onClick={() => {
            if (scenario) {
              setActiveGroupCase(groupId, caseRec.id);
              startSimulation(scenario);
              onOpen();
            }
          }}
          disabled={!scenario}
          className="text-xs font-semibold text-blue-700 hover:text-blue-900 disabled:opacity-50"
        >
          Run case →
        </button>
      </div>
    </div>
  );
}
