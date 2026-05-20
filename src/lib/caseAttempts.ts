import { collection, getDocs, setDoc, doc } from 'firebase/firestore';
import { db } from './firebase';
import { CaseAttempt } from '../types';

const CASE_ATTEMPTS_FALLBACK_KEY = 'monica_attempts';

export async function saveCaseAttempt(attempt: CaseAttempt): Promise<void> {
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
