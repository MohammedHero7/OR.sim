import { collection, getDocs, setDoc, deleteDoc, doc } from 'firebase/firestore';
import { db } from './firebase';
import {
  CustomScenario,
  Scenario,
  SuccessCriterion,
  ActionLog,
  PatientState,
} from '../types';
import { normalizeEvents } from '../data/scenarioAuthoring';

const CUSTOM_SCENARIOS_FALLBACK_KEY = 'monica_custom_scenarios';

// The local store doubles as an offline cache and an upload queue. `_synced`
// marks entries known to be on the server, so a scenario deleted on another
// device is never re-uploaded from a stale cache. Entries without the flag
// predate it — they were saved while the rules rejected every write, so none
// of them reached the server.
type LocalScenario = CustomScenario & { _synced?: boolean };

function readLocalScenarios(): LocalScenario[] {
  try {
    return JSON.parse(localStorage.getItem(CUSTOM_SCENARIOS_FALLBACK_KEY) || '[]');
  } catch {
    return [];
  }
}

function upsertLocalScenario(scenario: CustomScenario, synced: boolean): void {
  const all = readLocalScenarios();
  const entry: LocalScenario = { ...scenario, _synced: synced };
  const idx = all.findIndex((s) => s.id === scenario.id);
  if (idx >= 0) all[idx] = entry;
  else all.push(entry);
  localStorage.setItem(CUSTOM_SCENARIOS_FALLBACK_KEY, JSON.stringify(all));
}

const withoutLocalFlags = ({ _synced: _ignored, ...rest }: LocalScenario): CustomScenario => rest;

export async function listGroupScenarios(groupId: string): Promise<CustomScenario[]> {
  try {
    const scenariosRef = collection(db, 'groups', groupId, 'customScenarios');
    const snapshot = await getDocs(scenariosRef);
    return snapshot.docs.map((doc) => doc.data() as CustomScenario);
  } catch (error) {
    console.error('Failed to fetch group scenarios, using fallback:', error);
    const fallback = localStorage.getItem(CUSTOM_SCENARIOS_FALLBACK_KEY);
    return fallback ? JSON.parse(fallback).filter((s: CustomScenario) => s.groupId === groupId) : [];
  }
}

/**
 * Group scenarios on this device that the group can't see: saves that failed
 * (`_synced: false`), and copies from before the sync flag existed that are
 * not on the server. The latter could also be scenarios deleted on another
 * device, so nothing is uploaded automatically — the owner decides.
 * Flag-less copies that *are* on the server are marked synced here.
 */
export async function listUnsharedGroupScenarios(groupId: string): Promise<CustomScenario[]> {
  const local = readLocalScenarios().filter((s) => s.groupId === groupId && s._synced !== true);
  if (local.length === 0) return [];
  let remoteIds: Set<string>;
  try {
    const snapshot = await getDocs(collection(db, 'groups', groupId, 'customScenarios'));
    remoteIds = new Set(snapshot.docs.map((d) => d.id));
  } catch {
    return []; // can't compare with the server — say nothing rather than guess
  }
  const unshared: CustomScenario[] = [];
  for (const s of local) {
    if (s._synced === undefined && remoteIds.has(s.id)) upsertLocalScenario(withoutLocalFlags(s), true);
    else unshared.push(withoutLocalFlags(s));
  }
  return unshared;
}

/** Owner-only: upload the given unshared scenarios. Returns how many made it. */
export async function shareLocalGroupScenarios(groupId: string, ids: string[]): Promise<number> {
  const wanted = new Set(ids);
  let shared = 0;
  for (const s of readLocalScenarios().filter((x) => x.groupId === groupId && wanted.has(x.id))) {
    const scenario = withoutLocalFlags(s);
    try {
      await setDoc(doc(db, 'groups', groupId, 'customScenarios', s.id), scenario);
      upsertLocalScenario(scenario, true);
      shared++;
    } catch (error) {
      console.warn('shareLocalGroupScenarios: could not share', s.id, error);
    }
  }
  return shared;
}

/** Drop local-only copies the owner doesn't want to share. */
export function discardLocalGroupScenarios(groupId: string, ids: string[]): void {
  const drop = new Set(ids);
  localStorage.setItem(
    CUSTOM_SCENARIOS_FALLBACK_KEY,
    JSON.stringify(readLocalScenarios().filter((s) => !(s.groupId === groupId && drop.has(s.id))))
  );
}

export async function listPersonalScenarios(userId: string): Promise<CustomScenario[]> {
  try {
    const scenariosRef = collection(db, 'users', userId, 'customScenarios');
    const snapshot = await getDocs(scenariosRef);
    return snapshot.docs.map((doc) => doc.data() as CustomScenario);
  } catch (error) {
    console.error('Failed to fetch personal scenarios, using fallback:', error);
    const fallback = localStorage.getItem(CUSTOM_SCENARIOS_FALLBACK_KEY);
    return fallback ? JSON.parse(fallback).filter((s: CustomScenario) => !s.groupId) : [];
  }
}

export async function saveCustomScenario(scenario: CustomScenario): Promise<void> {
  try {
    const path = scenario.groupId
      ? ['groups', scenario.groupId, 'customScenarios', scenario.id]
      : ['users', scenario.createdBy, 'customScenarios', scenario.id];

    const docRef = path.length === 4
      ? doc(db, path[0], path[1], path[2], path[3])
      : doc(db, path[0], path[1], path[2], path[3]);

    await setDoc(docRef, scenario);
    upsertLocalScenario(scenario, true);
  } catch (error) {
    // Keep it on this device so nothing is lost, but don't pretend it's shared:
    // the builder shows this, and the group page offers to share it later.
    console.error('Failed to save scenario:', error);
    upsertLocalScenario(scenario, false);
    throw new Error(
      `Saved on this device only — it couldn't be shared (${error instanceof Error ? error.message : String(error)}). ` +
        'Try again, or share it later from the group\'s Scenarios list.'
    );
  }
}

export async function deleteCustomScenario(scenarioId: string, groupId?: string): Promise<void> {
  try {
    const docRef = groupId
      ? doc(db, 'groups', groupId, 'customScenarios', scenarioId)
      : doc(db, 'users', '', 'customScenarios', scenarioId);

    await deleteDoc(docRef);

    // Update fallback
    const all: CustomScenario[] = JSON.parse(localStorage.getItem(CUSTOM_SCENARIOS_FALLBACK_KEY) || '[]');
    localStorage.setItem(
      CUSTOM_SCENARIOS_FALLBACK_KEY,
      JSON.stringify(all.filter((s) => s.id !== scenarioId))
    );
  } catch (error) {
    console.error('Failed to delete scenario:', error);
    const all: CustomScenario[] = JSON.parse(localStorage.getItem(CUSTOM_SCENARIOS_FALLBACK_KEY) || '[]');
    localStorage.setItem(
      CUSTOM_SCENARIOS_FALLBACK_KEY,
      JSON.stringify(all.filter((s) => s.id !== scenarioId))
    );
  }
}

export function evaluateSuccessCriteria(
  criterion: SuccessCriterion | null | undefined,
  state: PatientState,
  logs: ActionLog[]
): boolean {
  if (!criterion) return true;

  switch (criterion.type) {
    case 'vital_reaches':
      if (!criterion.vital || criterion.operator === undefined || criterion.value === undefined) return false;
      const vitalValue = (state as any)[criterion.vital];
      return evalOp(vitalValue, criterion.operator, criterion.value);

    case 'action_performed':
      if (!criterion.actionFragment) return false;
      return logs.some((l) => l.description.toLowerCase().includes(criterion.actionFragment!.toLowerCase()));

    case 'medication_given':
      if (!criterion.medId) return false;
      return logs.some((l) => l.actionType === 'medication' && l.details?.medId === criterion.medId);

    case 'any_of':
      if (!criterion.children || criterion.children.length === 0) return true;
      return criterion.children.some((c) => evaluateSuccessCriteria(c, state, logs));

    case 'all_of':
      if (!criterion.children || criterion.children.length === 0) return true;
      return criterion.children.every((c) => evaluateSuccessCriteria(c, state, logs));

    default:
      return true;
  }
}

function evalOp(left: any, op: string, right: any): boolean {
  switch (op) {
    case '<':
      return left < right;
    case '<=':
      return left <= right;
    case '>':
      return left > right;
    case '>=':
      return left >= right;
    case '==':
      return left === right;
    default:
      return false;
  }
}

export function customScenarioToRuntime(cs: CustomScenario): Scenario {
  return {
    id: cs.id,
    name: cs.name,
    category: cs.category,
    description: cs.description,
    difficulty: cs.difficulty,
    initialState: cs.initialState,
    successCriteria: (state, logs) => evaluateSuccessCriteria(cs.successCriteria, state, logs),
    failState: (state) => state.status === 'dead' || state.isArrested,
    hints: cs.hints,
    patientInfo: cs.patientInfo,
    scriptedEvents: normalizeEvents(cs.scriptedEvents),
  };
}
