import { collection, getDoc, getDocs, setDoc, doc } from 'firebase/firestore';
import { db } from './firebase';
import { CaseAttempt } from '../types';

const CASE_ATTEMPTS_FALLBACK_KEY = 'monica_attempts';

// Local store = attempts that couldn't be uploaded yet (offline, or rules that
// predate attempts). Uploaded later by uploadPendingAttempts.
function readPending(): CaseAttempt[] {
  try {
    return JSON.parse(localStorage.getItem(CASE_ATTEMPTS_FALLBACK_KEY) || '[]');
  } catch {
    return [];
  }
}

function writePending(all: CaseAttempt[]): void {
  localStorage.setItem(CASE_ATTEMPTS_FALLBACK_KEY, JSON.stringify(all));
}

/** Upload one attempt under the member's roster name (the rules require it). */
async function uploadAttempt(attempt: CaseAttempt): Promise<void> {
  const m = await getDoc(doc(db, 'groups', attempt.groupId, 'members', attempt.userId));
  const rosterName = m.exists() ? (m.data() as { displayName?: string }).displayName : undefined;
  const toSave = rosterName ? { ...attempt, displayName: rosterName } : attempt;
  await setDoc(doc(db, 'groups', attempt.groupId, 'cases', attempt.caseId, 'attempts', attempt.id), toSave);
}

export async function saveCaseAttempt(attempt: CaseAttempt): Promise<void> {
  try {
    await uploadAttempt(attempt);
  } catch (error) {
    console.error('Failed to save case attempt, keeping it to retry:', error);
    writePending([...readPending().filter((a) => a.id !== attempt.id), attempt]);
  }
}

/** Retry this user's attempts that never reached the server (e.g. recorded
 *  while older rules rejected them). Only your own attempts can be uploaded. */
export async function uploadPendingAttempts(userId: string): Promise<void> {
  const pending = readPending();
  const mine = pending.filter((a) => a.userId === userId);
  if (mine.length === 0) return;
  const done = new Set<string>();
  for (const a of mine) {
    try {
      await uploadAttempt(a);
      done.add(a.id);
    } catch {
      /* keep for next time */
    }
  }
  if (done.size) writePending(readPending().filter((a) => !done.has(a.id)));
}

export async function listCaseAttempts(groupId: string, caseId: string): Promise<CaseAttempt[]> {
  try {
    const attemptsRef = collection(db, 'groups', groupId, 'cases', caseId, 'attempts');
    const snapshot = await getDocs(attemptsRef);
    return snapshot.docs.map((doc) => doc.data() as CaseAttempt);
  } catch (error) {
    console.error('Failed to fetch case attempts, using fallback:', error);
    const fallback = localStorage.getItem(CASE_ATTEMPTS_FALLBACK_KEY);
    return fallback
      ? JSON.parse(fallback).filter((a: CaseAttempt) => a.groupId === groupId && a.caseId === caseId)
      : [];
  }
}
