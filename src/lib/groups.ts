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
  writeBatch,
} from 'firebase/firestore';
import { auth, db } from './firebase';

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
  /** Code presented when joining — the rules check it against the group's. */
  inviteCode?: string;
  canCreateScenarios?: boolean;
}

/** What an invite code resolves to. Readable by anyone holding the code, so a
 *  visitor can see which group they're joining before they are a member. */
export interface InviteTarget {
  code: string;
  groupId: string;
  groupName: string;
  ownerName: string;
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

// 32 symbols without look-alikes (0/O, 1/I). 8 symbols = 40 random bits; the
// rules require exactly 8 characters.
const INVITE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export function newInviteCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (b) => INVITE_ALPHABET[b & 31]).join('');
}

/** true = the invite document exists (link works for others); false = it
 *  doesn't (or rules predate invites); null = couldn't tell (offline). */
export async function isInviteActive(code: string): Promise<boolean | null> {
  try {
    return (await getDoc(doc(db, 'invites', normalizeInviteCode(code)))).exists();
  } catch (error) {
    return isPermissionDenied(error) ? false : null;
  }
}

// Checked by code, not class: transaction reads reject with a plain
// FirebaseError rather than a FirestoreError instance.
const isPermissionDenied = (e: unknown) =>
  typeof e === 'object' && e !== null && (e as { code?: unknown }).code === 'permission-denied';
const byNewest = (a: Group, b: Group) => b.createdAt.localeCompare(a.createdAt);
const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function normalizeInviteCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function inviteRecord(group: Group) {
  return {
    code: group.inviteCode,
    groupId: group.id,
    groupName: group.name,
    ownerName: group.ownerName,
    createdAt: group.createdAt,
  };
}

// ── Groups ──────────────────────────────────────────────────────────────────

export async function listGroups(ownerId: string): Promise<Group[]> {
  try {
    // Sorted here rather than with orderBy(): equality on one field plus an
    // order on another needs a composite index the project may not have.
    const q = query(collection(db, 'groups'), where('ownerId', '==', ownerId));
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => d.data() as Group).sort(byNewest);
  } catch (error) {
    console.warn('listGroups: falling back to local store', error);
    return readLocal<Group>(KEY_GROUPS).filter((g) => g.ownerId === ownerId);
  }
}

/**
 * Resolve an invite code. Invite documents (`invites/{code}`) are readable by
 * anyone who knows the code; groups made before they existed are found by the
 * owner's own query and on the owner's browser. Returns null when the code
 * matches nothing; throws only when the server can't be reached.
 */
export async function findGroupByInvite(rawCode: string): Promise<InviteTarget | null> {
  const code = normalizeInviteCode(rawCode);
  if (!code) return null;

  try {
    const snap = await getDoc(doc(db, 'invites', code));
    if (snap.exists()) {
      const d = snap.data() as ReturnType<typeof inviteRecord>;
      return { code, groupId: d.groupId, groupName: d.groupName, ownerName: d.ownerName };
    }
  } catch (error) {
    // permission-denied means rules that predate invite documents — try the
    // older lookups below. Anything else is a connectivity problem.
    if (!isPermissionDenied(error)) {
      throw new Error(`Couldn't check that invite — ${errorText(error)}. Check your connection and try again.`);
    }
  }

  const uid = auth.currentUser?.uid;
  if (uid) {
    try {
      const q = query(collection(db, 'groups'), where('ownerId', '==', uid), where('inviteCode', '==', code));
      const snap = await getDocs(q);
      if (!snap.empty) {
        const g = snap.docs[0].data() as Group;
        void ensureInvite(g);
        return { code, groupId: g.id, groupName: g.name, ownerName: g.ownerName };
      }
    } catch {
      /* not the owner, or offline — fall through */
    }
  }

  const local = readLocal<Group>(KEY_GROUPS).find((g) => g.inviteCode === code);
  return local ? { code, groupId: local.id, groupName: local.name, ownerName: local.ownerName } : null;
}

/** The group, if the current user may read it (owner or member); else null. */
export async function fetchGroupIfMember(id: string): Promise<Group | null> {
  try {
    const snap = await getDoc(doc(db, 'groups', id));
    return snap.exists() ? (snap.data() as Group) : null;
  } catch {
    return null;
  }
}

export async function findGroupById(id: string): Promise<Group | null> {
  const remote = await fetchGroupIfMember(id);
  return remote ?? readLocal<Group>(KEY_GROUPS).find((g) => g.id === id) ?? null;
}

/**
 * Publish (or refresh) a group's invite document so its link and code work
 * for everyone. Owner-only; safe to call repeatedly. Groups created before
 * invite documents existed get theirs the next time the owner opens Groups.
 */
export async function ensureInvite(group: Group): Promise<void> {
  if (auth.currentUser?.uid !== group.ownerId) return;
  try {
    const ref = doc(db, 'invites', group.inviteCode);
    const snap = await getDoc(ref);
    const d = snap.exists() ? (snap.data() as ReturnType<typeof inviteRecord>) : null;
    if (d && d.groupId === group.id && d.groupName === group.name && d.ownerName === group.ownerName) return;
    if (d && d.groupId !== group.id) {
      console.warn(`Invite code ${group.inviteCode} already belongs to another group; not overwriting.`);
      return;
    }
    await setDoc(ref, inviteRecord(group));
  } catch (error) {
    console.warn('ensureInvite: could not publish invite for group', group.id, error);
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

const membershipRef = (userId: string, groupId: string) => doc(db, 'users', userId, 'groups', groupId);

/** Record "I belong to this group" under the user's own document. */
async function indexMembership(userId: string, groupId: string, role: GroupMember['role'], joinedAt: string): Promise<void> {
  try {
    await setDoc(membershipRef(userId, groupId), { groupId, role, joinedAt });
  } catch (error) {
    console.warn('indexMembership: could not record membership', groupId, error);
  }
}

/**
 * Groups the user belongs to as a member, on any device: the per-user
 * membership index first, then a collection-group scan of `members` for
 * memberships made before the index existed (needs the collection-group index
 * in firestore.indexes.json; silently skipped without it).
 */
export async function listMemberGroups(userId: string): Promise<Group[]> {
  if (!userId) return [];
  const indexed = new Set<string>();
  const legacy = new Set<string>();

  try {
    const snap = await getDocs(collection(db, 'users', userId, 'groups'));
    snap.docs.forEach((d) => indexed.add(d.id));
  } catch (error) {
    console.warn('listMemberGroups: membership index unavailable', error);
  }

  try {
    const snap = await getDocs(query(collectionGroup(db, 'members'), where('userId', '==', userId)));
    snap.docs.forEach((d) => {
      const gid = (d.data() as GroupMember).groupId;
      if (gid && !indexed.has(gid)) legacy.add(gid);
    });
  } catch {
    /* rules or collection-group index not deployed — the index above covers new joins */
  }

  const groups = (await Promise.all([...indexed, ...legacy].map((gid) => fetchGroupIfMember(gid)))).filter(
    (g): g is Group => g !== null
  );
  // Backfill the index for legacy memberships so the next lookup is direct.
  for (const g of groups) {
    if (legacy.has(g.id) && g.ownerId !== userId) void indexMembership(userId, g.id, 'student', new Date().toISOString());
  }
  return groups;
}

/** Every group the user can see — owned, joined-as-member, and joined-on-this-device — de-duped, newest first. Never throws. */
export async function listMyGroups(userId: string): Promise<Group[]> {
  const [owned, joined, remembered] = await Promise.all([
    listGroups(userId),
    listMemberGroups(userId),
    listRememberedGroups().catch(() => [] as Group[]),
  ]);
  const byId = new Map<string, Group>();
  for (const g of [...owned, ...joined, ...remembered]) byId.set(g.id, g);

  // Groups joined on this device before the membership index existed: index
  // them now so they also appear on the member's other devices.
  const joinedIds = new Set(joined.map((g) => g.id));
  for (const g of remembered) {
    if (g.ownerId !== userId && !joinedIds.has(g.id)) {
      void getDoc(doc(db, `groups/${g.id}/members`, userId))
        .then((m) => {
          if (m.exists()) return indexMembership(userId, g.id, 'student', (m.data() as GroupMember).joinedAt);
        })
        .catch(() => undefined);
    }
  }
  // Older groups may not have a public invite document yet.
  for (const g of owned) void ensureInvite(g);

  return Array.from(byId.values()).sort(byNewest);
}

class InviteCodeTaken extends Error {}

export async function createGroup(
  ownerId: string,
  ownerName: string,
  name: string
): Promise<Group> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const now = new Date().toISOString();
    const group: Group = { id: crypto.randomUUID(), name, inviteCode: newInviteCode(), ownerId, ownerName, createdAt: now };
    const groupRef = doc(db, 'groups', group.id);
    const ownerMember: GroupMember = {
      id: ownerId,
      groupId: group.id,
      userId: ownerId,
      displayName: ownerName,
      role: 'owner',
      joinedAt: now,
    };

    try {
      await runTransaction(db, async (t) => {
        const inviteRef = doc(db, 'invites', group.inviteCode);
        if ((await t.get(inviteRef)).exists()) throw new InviteCodeTaken();
        t.set(groupRef, group);
        t.set(doc(db, `groups/${group.id}/members`, ownerId), ownerMember);
        t.set(inviteRef, inviteRecord(group));
        t.set(membershipRef(ownerId, group.id), { groupId: group.id, role: 'owner', joinedAt: now });
      });
      return group;
    } catch (error) {
      if (error instanceof InviteCodeTaken) continue;
      if (!isPermissionDenied(error)) throw new Error(`Couldn't create the group — ${errorText(error)}`);
      // Rules that predate invite documents: write just the group and its
      // owner so creating groups keeps working until the new rules deploy.
      try {
        await runTransaction(db, async (t) => {
          t.set(groupRef, group);
          t.set(doc(db, `groups/${group.id}/members`, ownerId), ownerMember);
        });
        return group;
      } catch (legacyError) {
        throw new Error(`Couldn't create the group — ${errorText(legacyError)}`);
      }
    }
  }
  throw new Error("Couldn't generate a unique invite code. Please try again.");
}

export async function deleteGroup(group: Group): Promise<void> {
  // The invite first: its delete rule checks ownership on the group document.
  try {
    await deleteDoc(doc(db, 'invites', group.inviteCode));
  } catch (error) {
    console.warn('deleteGroup: could not remove invite', error);
  }
  try {
    await deleteDoc(doc(db, 'groups', group.id));
  } catch (error) {
    throw new Error(`Couldn't delete the group — ${errorText(error)}`);
  }
  void deleteDoc(membershipRef(group.ownerId, group.id)).catch(() => undefined);

  writeLocal(KEY_GROUPS, readLocal<Group>(KEY_GROUPS).filter((g) => g.id !== group.id));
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

/**
 * Join a group from an invite. Idempotent: if the user is already a member (or
 * the owner) nothing is written. The member record and the user's membership
 * index are written together. Throws with a readable message on failure —
 * nothing is faked locally, so a failed join never looks like a success.
 */
export async function joinGroup(invite: InviteTarget, displayName: string, userId: string): Promise<GroupMember> {
  const { groupId } = invite;
  const memberRef = doc(db, `groups/${groupId}/members`, userId);

  try {
    const existing = await getDoc(memberRef);
    if (existing.exists()) {
      const m = existing.data() as GroupMember;
      rememberJoinedGroup(groupId);
      void indexMembership(userId, groupId, m.role, m.joinedAt);
      return m;
    }
  } catch {
    /* fall through to the write, which reports the real problem */
  }

  const member: GroupMember = {
    id: userId,
    groupId,
    userId,
    displayName,
    role: 'student',
    joinedAt: new Date().toISOString(),
    inviteCode: invite.code,
  };

  const batch = writeBatch(db);
  batch.set(memberRef, member);
  batch.set(membershipRef(userId, groupId), { groupId, role: 'student', joinedAt: member.joinedAt });
  try {
    await batch.commit();
  } catch (error) {
    if (!isPermissionDenied(error)) throw new Error(`Couldn't join the group — ${errorText(error)}`);
    // Either rules that predate the membership index, or a stale invite.
    try {
      await setDoc(memberRef, member);
    } catch {
      throw new Error('This invite is no longer valid. Ask the group owner for a fresh link or code.');
    }
  }
  rememberJoinedGroup(groupId);
  return member;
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
  } catch (error) {
    // Don't fake it locally: a case only this browser can see helps nobody.
    throw new Error(`Couldn't add the case — ${errorText(error)}`);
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
