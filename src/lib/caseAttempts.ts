import { collection, getDoc, getDocs, setDoc, doc } from 'firebase/firestore';
import { db } from './firebase';
import { CaseAttempt } from '../types';

const CASE_ATTEMPTS_FALLBACK_KEY = 'monica_attempts';

export async function saveCaseAttempt(attempt: CaseAttempt): Promise<void> {
  // Label the attempt with the name the member chose for the roster, which is
  // what the owner recognises, rather than their account name.
  try {
    const m = await getDoc(doc(db, 'groups', attempt.groupId, 'members', attempt.userId));
    const rosterName = m.exists() ? (m.data() as { displayName?: string }).displayName : undefined;
    if (rosterName) attempt = { ...attempt, displayName: rosterName };
  } catch {
    /* keep the account name */
  }
  try {
    const attemptsRef = doc(
      db,
      'groups',
      attempt.groupId,
      'cases',
      attempt.caseId,
      'attempts',
      attempt.id
    );
    await setDoc(attemptsRef, attempt);

    // Update fallback
    const all: CaseAttempt[] = JSON.parse(localStorage.getItem(CASE_ATTEMPTS_FALLBACK_KEY) || '[]');
    all.push(attempt);
    localStorage.setItem(CASE_ATTEMPTS_FALLBACK_KEY, JSON.stringify(all));
  } catch (error) {
    console.error('Failed to save case attempt:', error);
    const all: CaseAttempt[] = JSON.parse(localStorage.getItem(CASE_ATTEMPTS_FALLBACK_KEY) || '[]');
    all.push(attempt);
    localStorage.setItem(CASE_ATTEMPTS_FALLBACK_KEY, JSON.stringify(all));
  }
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
