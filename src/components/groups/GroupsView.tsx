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
  updateMemberPermission,
} from '../../lib/groups';
import { SCENARIOS } from '../../data/scenarios';
import { REGIONAL_TECHNIQUES } from '../../data/regional';
import { useSim } from '../../context/SimulationContext';
import ScenarioBuilder from './ScenarioBuilder';
import CaseAttemptsModal from './CaseAttemptsModal';
import { listGroupScenarios, customScenarioToRuntime } from '../../lib/customScenarios';

export default function GroupsView({ onOpenSimulator }: { onOpenSimulator: () => void }) {
  const { user } = useAuth();
  const [groups, setGroups] = useState<Group[]>([]);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [autoJoinNote, setAutoJoinNote] = useState<string | null>(null);

  const refreshGroups = useCallback(async () => {
    if (!user) return;
    const my = await listGroups(user.id);
    // Also include any group I joined as a student.
    setGroups(my);
  }, [user]);

  useEffect(() => {
    refreshGroups();
  }, [refreshGroups]);

  // Auto-join when arriving via invite URL.
  useEffect(() => {
    if (!user) return;
    const { code, name } = readInviteFromUrl();
    if (!code) return;
    (async () => {
      const g = await findGroupByInvite(code);
      if (!g) {
        setAutoJoinNote(`Invite code "${code}" not found.`);
        clearInviteFromUrl();
        return;
      }
      const display = name || user.displayName;
      await joinGroup(g.id, display, user.guest ? null : user.id);
      setActiveGroupId(g.id);
      setAutoJoinNote(`Joined "${g.name}" as ${display}.`);
      clearInviteFromUrl();
      refreshGroups();
    })();
  }, [user, refreshGroups]);

  if (!user) return null;

  const activeGroup = groups.find((g) => g.id === activeGroupId);

  return (
    <div className="h-full overflow-y-auto bg-gray-50">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6">
        {!activeGroup ? (
          <>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2 text-blue-700">
                <Users size={20} />
                <h1 className="text-xl font-bold">Groups & Cases</h1>
              </div>
              <button
                onClick={() => setShowCreate(true)}
                className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold px-3 py-2 rounded-lg"
              >
                <Plus size={14} /> New group
              </button>
            </div>

            {autoJoinNote && (
              <div className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
                {autoJoinNote}
              </div>
            )}

            <p className="text-sm text-gray-500 mb-4">
              Create a group to organise scenarios for your trainees, share an invite link,
              and track which cases each student is working through.
            </p>

            {groups.length === 0 ? (
              <div className="bg-white rounded-xl border border-dashed border-gray-300 p-10 text-center">
                <Users size={28} className="mx-auto text-gray-400 mb-3" />
                <p className="text-sm text-gray-500">
                  No groups yet. Create one to get an invite link.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {groups.map((g) => (
                  <button
                    key={g.id}
                    onClick={() => setActiveGroupId(g.id)}
                    className="text-left bg-white rounded-lg border border-gray-200 hover:border-blue-400 hover:shadow-md transition-all p-4"
                  >
                    <div className="font-bold text-gray-900">{g.name}</div>
                    <div className="text-xs text-gray-500 mt-0.5">
                      Owner: {g.ownerName}
                    </div>
                    <div className="text-xs text-gray-400 mt-1">
                      Code <span className="font-mono text-gray-600">{g.inviteCode}</span>
                    </div>
                    <div className="flex items-center gap-1 text-xs text-blue-600 mt-3 font-semibold">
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
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-white rounded-xl max-w-md w-full p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between mb-3">
          <h2 className="text-lg font-bold">Create a group</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-700">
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
          className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:border-blue-400"
        />
        {error && <div className="mt-2 text-xs text-red-600">{error}</div>}
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={onClose} className="px-3 py-1.5 text-sm text-gray-600 hover:text-gray-800">
            Cancel
          </button>
          <button
            onClick={submit}
            disabled={busy}
            className="px-4 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold rounded-lg disabled:opacity-50"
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
  const [studentName, setStudentName] = useState('');
  const [copied, setCopied] = useState(false);
  const url = buildInviteUrl(group.inviteCode, studentName.trim() || undefined);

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
              Share this link. Optionally pre-fill the student's name so it appears
              in the roster automatically when they accept.
            </p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-700">
            <X size={18} />
          </button>
        </div>

        <label className="text-xs font-semibold text-gray-600 uppercase tracking-wider">
          Student name (optional)
        </label>
        <input
          type="text"
          value={studentName}
          onChange={(e) => setStudentName(e.target.value)}
          placeholder="e.g. Jane Doe"
          className="mt-1 w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:border-blue-400"
        />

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
          <div className="font-mono text-base text-gray-900">{group.inviteCode}</div>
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
