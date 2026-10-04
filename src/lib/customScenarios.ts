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
 * Owner-only: upload group scenarios that only ever reached this browser's
 * fallback store (older rules rejected every save), so members can see them.
 * Returns how many were published.
 */
export async function publishLocalGroupScenarios(groupId: string): Promise<number> {
  const local: CustomScenario[] = JSON.parse(localStorage.getItem(CUSTOM_SCENARIOS_FALLBACK_KEY) || '[]')
    .filter((s: CustomScenario) => s.groupId === groupId);
  if (local.length === 0) return 0;
  let remoteIds: Set<string>;
  try {
    const snapshot = await getDocs(collection(db, 'groups', groupId, 'customScenarios'));
    remoteIds = new Set(snapshot.docs.map((d) => d.id));
  } catch {
    return 0; // can't read the group's scenarios — nothing safe to do
  }
  let published = 0;
  for (const s of local.filter((x) => !remoteIds.has(x.id))) {
    try {
      await setDoc(doc(db, 'groups', groupId, 'customScenarios', s.id), s);
      published++;
    } catch (error) {
      console.warn('publishLocalGroupScenarios: could not publish', s.id, error);
    }
  }
  return published;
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

    // Update fallback
    const all: CustomScenario[] = JSON.parse(localStorage.getItem(CUSTOM_SCENARIOS_FALLBACK_KEY) || '[]');
    const idx = all.findIndex((s) => s.id === scenario.id);
    if (idx >= 0) {
      all[idx] = scenario;
    } else {
      all.push(scenario);
    }
    localStorage.setItem(CUSTOM_SCENARIOS_FALLBACK_KEY, JSON.stringify(all));
  } catch (error) {
    console.error('Failed to save scenario:', error);
    const all: CustomScenario[] = JSON.parse(localStorage.getItem(CUSTOM_SCENARIOS_FALLBACK_KEY) || '[]');
    const idx = all.findIndex((s) => s.id === scenario.id);
    if (idx >= 0) {
      all[idx] = scenario;
    } else {
      all.push(scenario);
    }
    localStorage.setItem(CUSTOM_SCENARIOS_FALLBACK_KEY, JSON.stringify(all));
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
