// Groups + cases + members store.
// Persists to Firestore when configured; falls back to a localStorage store
// so trainees can still play with groups in offline / demo mode.

import { 
  collection, 
  collectionGroup,
  doc, 
  getDoc,
  getDocs, 
  setDoc, 
  deleteDoc, 
  query, 
  where, 
  orderBy,
  runTransaction,
  FirestoreError
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';

export interface Group {
  id: string;
  name: string;
  inviteCode: string; // short token used in invite URLs
  ownerId: string;
  ownerName: string;
  createdAt: string;
}

export interface GroupMember {
  id: string;
  groupId: string;
  userId: string | null; // null for guest students
  displayName: string;
  role: 'owner' | 'student';
  joinedAt: string;
  canCreateScenarios?: boolean;
}

export interface CaseRecord {
  id: string;
  groupId: string;
  scenarioId: string;
  title: string;
  regionalTechniqueId: string | null;
  notes: string;
  createdAt: string;
}

const KEY_GROUPS = 'monica_groups';
const KEY_MEMBERS = 'monica_members';
const KEY_CASES = 'monica_cases';
// Group ids this browser has joined via an invite — lets students (incl. guests,
// who have no durable account) find a group again after leaving the detail view.
const KEY_JOINED = 'monica_joined_group_ids';

function readLocal<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T[]) : [];
  } catch {
    return [];
  }
}

function writeLocal<T>(key: string, value: T[]): void {
  localStorage.setItem(key, JSON.stringify(value));
}

// We check for Firestore connection by trying a simple action or checking config
// In this environment, we assume Firebase is configured if we are here.

export function newInviteCode(): string {
  // 6-character base32-ish token, URL-safe.
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  return Array.from(bytes)
    .map((b) => b.toString(36).padStart(2, '0'))
    .join('')
    .slice(0, 8)
    .toUpperCase();
}

// ── Groups ──────────────────────────────────────────────────────────────────

export async function listGroups(ownerId: string): Promise<Group[]> {
  try {
    const q = query(collection(db, 'groups'), where('ownerId', '==', ownerId), orderBy('createdAt', 'desc'));
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => doc.data() as Group);
  } catch (error) {
    if (error instanceof FirestoreError && error.code === 'permission-denied') {
      // Fallback to local if permission denied or offline
      return readLocal<Group>(KEY_GROUPS).filter((g) => g.ownerId === ownerId);
    }
    handleFirestoreError(error, OperationType.LIST, 'groups');
    return [];
  }
}

export async function findGroupByInvite(code: string): Promise<Group | null> {
  try {
    const q = query(collection(db, 'groups'), where('inviteCode', '==', code));
    const snapshot = await getDocs(q);
    if (snapshot.empty) {
      const local = readLocal<Group>(KEY_GROUPS);
      return local.find((g) => g.inviteCode === code) ?? null;
    }
    return snapshot.docs[0].data() as Group;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'groups');
    return null;
  }
}

export async function findGroupById(id: string): Promise<Group | null> {
  try {
    const snap = await getDoc(doc(db, 'groups', id));
    if (snap.exists()) return snap.data() as Group;
    return readLocal<Group>(KEY_GROUPS).find((g) => g.id === id) ?? null;
  } catch {
    return readLocal<Group>(KEY_GROUPS).find((g) => g.id === id) ?? null;
  }
}

// ── "groups I can see" — owned + joined ──────────────────────────────────────

function getRememberedGroupIds(): string[] {
  try {
    return JSON.parse(localStorage.getItem(KEY_JOINED) || '[]') as string[];
  } catch {
    return [];
  }
}

export function rememberJoinedGroup(groupId: string): void {
  try {
    const ids = getRememberedGroupIds();
    if (!ids.includes(groupId)) {
      ids.push(groupId);
      localStorage.setItem(KEY_JOINED, JSON.stringify(ids));
    }
  } catch {
    /* ignore */
  }
}

/** Groups this browser has joined via invite (covers guests with no account). */
export async function listRememberedGroups(): Promise<Group[]> {
  const ids = getRememberedGroupIds();
  if (ids.length === 0) return [];
  const groups = await Promise.all(ids.map((gid) => findGroupById(gid)));
  return groups.filter((g): g is Group => g !== null);
}

/**
 * Groups the user belongs to as a member (found by scanning the `members`
 * sub-collections). This is what lets a signed-in student who joined via a link
 * find that group again, instead of it disappearing once they leave the detail
 * view. Always falls back to the local store rather than throwing, so a missing
 * Firestore index can't take down the whole Groups page.
 */
export async function listMemberGroups(userId: string): Promise<Group[]> {
  if (!userId) return [];
  try {
    const q = query(collectionGroup(db, 'members'), where('userId', '==', userId));
    const memberSnap = await getDocs(q);
    const groupIds = Array.from(
      new Set(memberSnap.docs.map((d) => (d.data() as GroupMember).groupId))
    );
    const groups = await Promise.all(groupIds.map((gid) => findGroupById(gid)));
    return groups.filter((g): g is Group => g !== null);
  } catch (error) {
    console.warn('listMemberGroups: falling back to local store', error);
    const memberGroupIds = new Set(
      readLocal<GroupMember>(KEY_MEMBERS)
        .filter((m) => m.userId === userId)
        .map((m) => m.groupId)
    );
    return readLocal<Group>(KEY_GROUPS).filter((g) => memberGroupIds.has(g.id));
  }
}

/** Every group the user can see — owned, joined-as-member, and joined-on-this-device — de-duped, newest first. */
export async function listMyGroups(userId: string): Promise<Group[]> {
  const [owned, joined, remembered] = await Promise.all([
    listGroups(userId),
    listMemberGroups(userId),
    listRememberedGroups(),
  ]);
  const byId = new Map<string, Group>();
  for (const g of [...owned, ...joined, ...remembered]) byId.set(g.id, g);
  return Array.from(byId.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function createGroup(
  ownerId: string,
  ownerName: string,
  name: string
): Promise<Group> {
  const inviteCode = newInviteCode();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const group: Group = { id, name, inviteCode, ownerId, ownerName, createdAt: now };

  try {
    await runTransaction(db, async (transaction) => {
      const groupRef = doc(db, 'groups', id);
      const memberRef = doc(db, `groups/${id}/members`, ownerId);
      
      transaction.set(groupRef, group);
      transaction.set(memberRef, {
        id: ownerId,
        groupId: id,
        userId: ownerId,
        displayName: ownerName,
        role: 'owner',
        joinedAt: now,
      });
    });
    return group;
  } catch (error) {
    // Local fallback
    const all = readLocal<Group>(KEY_GROUPS);
    all.push(group);
    writeLocal(KEY_GROUPS, all);
    const members = readLocal<GroupMember>(KEY_MEMBERS);
    members.push({
      id: crypto.randomUUID(),
      groupId: id,
      userId: ownerId,
      displayName: ownerName,
      role: 'owner',
      joinedAt: now,
    });
    writeLocal(KEY_MEMBERS, members);
    
    console.warn('Failed to persist group to Firestore, saved locally:', error);
    return group;
  }
}

export async function deleteGroup(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'groups', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `groups/${id}`);
  }
  
  // Also clean up local
  const groups = readLocal<Group>(KEY_GROUPS).filter((g) => g.id !== id);
  writeLocal(KEY_GROUPS, groups);
}

// ── Members ─────────────────────────────────────────────────────────────────

export async function listMembers(groupId: string): Promise<GroupMember[]> {
  try {
    const q = query(collection(db, `groups/${groupId}/members`), orderBy('joinedAt', 'asc'));
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => doc.data() as GroupMember);
  } catch {
    return readLocal<GroupMember>(KEY_MEMBERS)
      .filter((m) => m.groupId === groupId)
      .sort((a, b) => a.joinedAt.localeCompare(b.joinedAt));
  }
}

export async function joinGroup(
  groupId: string,
  displayName: string,
  userId: string | null
): Promise<GroupMember> {
  const id = userId || crypto.randomUUID();
  const member: GroupMember = {
    id,
    groupId,
    userId,
    displayName,
    role: 'student',
    joinedAt: new Date().toISOString(),
  };

  // Record locally up-front so the group is reachable again even for guests
  // (no durable account) or if the Firestore write below fails.
  rememberJoinedGroup(groupId);

  try {
    await setDoc(doc(db, `groups/${groupId}/members`, id), member);
    return member;
  } catch {
    const existing = readLocal<GroupMember>(KEY_MEMBERS);
    existing.push(member);
    writeLocal(KEY_MEMBERS, existing);
    return member;
  }
}

// ── Cases ───────────────────────────────────────────────────────────────────

export async function listCases(groupId: string): Promise<CaseRecord[]> {
  try {
    const q = query(collection(db, `groups/${groupId}/cases`), orderBy('createdAt', 'desc'));
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => doc.data() as CaseRecord);
  } catch {
    return readLocal<CaseRecord>(KEY_CASES)
      .filter((c) => c.groupId === groupId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
}

export async function createCase(input: {
  groupId: string;
  scenarioId: string;
  title: string;
  regionalTechniqueId: string | null;
  notes: string;
}): Promise<CaseRecord> {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const c: CaseRecord = {
    id,
    groupId: input.groupId,
    scenarioId: input.scenarioId,
    title: input.title,
    regionalTechniqueId: input.regionalTechniqueId,
    notes: input.notes,
    createdAt: now,
  };

  try {
    await setDoc(doc(db, `groups/${input.groupId}/cases`, id), c);
    return c;
  } catch {
    const cases = readLocal<CaseRecord>(KEY_CASES);
    cases.push(c);
    writeLocal(KEY_CASES, cases);
    return c;
  }
}

export async function deleteCase(id: string, groupId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, `groups/${groupId}/cases`, id));
  } catch (error) {
    console.error('Failed to delete case from Firestore:', error);
  }
  
  const cases = readLocal<CaseRecord>(KEY_CASES).filter((c) => c.id !== id);
  writeLocal(KEY_CASES, cases);
}


// ── invite URL helpers ──────────────────────────────────────────────────────

export function buildInviteUrl(inviteCode: string): string {
  const url = new URL(window.location.origin + window.location.pathname);
  url.searchParams.set('invite', inviteCode);
  return url.toString();
}

export function readInviteFromUrl(): { code: string | null } {
  const params = new URLSearchParams(window.location.search);
  return { code: params.get('invite') };
}

export function clearInviteFromUrl(): void {
  const url = new URL(window.location.href);
  url.searchParams.delete('invite');
  url.searchParams.delete('name');
  window.history.replaceState({}, '', url.toString());
}

export async function updateMemberPermission(
  groupId: string,
  memberId: string,
  canCreateScenarios: boolean
): Promise<void> {
  try {
    await setDoc(doc(db, `groups/${groupId}/members`, memberId), { canCreateScenarios }, { merge: true });
  } catch (error) {
    console.error('Failed to update member permission:', error);
    const members = readLocal<GroupMember>(KEY_MEMBERS).map((m) =>
      m.id === memberId ? { ...m, canCreateScenarios } : m
    );
    writeLocal(KEY_MEMBERS, members);
  }
}
