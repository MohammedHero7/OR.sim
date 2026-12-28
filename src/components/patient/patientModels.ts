/* Patient model IDs
 *
 *   PT_<group>_<number>     group: AM = adult male, AF = adult female,
 *                                  C  = child (no sex in the code)
 *
 *   PT_AM_1, PT_AM_2, PT_AF_1, PT_C_1 …   (number 0 is for test models)
 *
 * Each model is a rigged GLB at public/patient/<ID>.glb (served as
 * /patient/<ID>.glb). Any rigged humanoid works with the clinical skin signs
 * (see clinicalSkin.ts); no per-model setup is needed.
 */

export type PatientGroup = 'AM' | 'AF' | 'C';

export interface PatientModelInfo {
  id: string;
  group: PatientGroup;
  age: 'adult' | 'child';
  sex: 'male' | 'female' | null;
  number: number;
  url: string;
}

export const PATIENT_ID_RE = /^PT_(AM|AF|C)_(0|[1-9]\d*)$/;

export const DEFAULT_PATIENT_ID = 'PT_AM_1';

/** Stands in until PT_AM_1 exists: it has the PT skeleton, so every animation works. */
export const STAND_IN_PATIENT_ID = 'PT_AM_0';

/** The model shipped before the PT_ naming; only used if no PT_ file loads. */
export const LEGACY_MODEL_URL = '/patient/Patient.glb';

export function patientModelUrl(id: string): string {
  return `/patient/${id}.glb`;
}

export function patientId(group: PatientGroup, number: number): string {
  return `PT_${group}_${Math.max(0, Math.floor(number))}`;
}

/** Parses "PT_AF_2" (case and spaces forgiven); null if it isn't a patient ID. */
export function parsePatientId(raw: string | null | undefined): PatientModelInfo | null {
  const id = (raw ?? '').trim().toUpperCase();
  const m = PATIENT_ID_RE.exec(id);
  if (!m) return null;
  const group = m[1] as PatientGroup;
  return {
    id,
    group,
    age: group === 'C' ? 'child' : 'adult',
    sex: group === 'AM' ? 'male' : group === 'AF' ? 'female' : null,
    number: Number(m[2]),
    url: patientModelUrl(id),
  };
}

/**
 * Which model a scenario's patient should use: its explicit `modelId` when
 * valid, otherwise the first child model for under-18s, otherwise PT_AM_1.
 */
export function resolvePatientId(info?: { modelId?: string; age?: number } | null): string {
  const explicit = parsePatientId(info?.modelId);
  if (explicit) return explicit.id;
  if (info?.age !== undefined && info.age < 18) return patientId('C', 1);
  return DEFAULT_PATIENT_ID;
}

/**
 * Model chosen for testing with `?patient=PT_AM_0` in the address bar. It sticks
 * for the browser tab (sessionStorage) so in-app navigation keeps it;
 * `?patient=default` clears it.
 */
export function testPatientOverride(): string | null {
  if (typeof window === 'undefined') return null;
  const KEY = 'orsim.testPatient';
  let fromUrl: string | null = null;
  try {
    fromUrl = new URLSearchParams(window.location.search).get('patient');
  } catch {
    fromUrl = null;
  }
  try {
    if (fromUrl !== null) {
      const parsed = parsePatientId(fromUrl);
      if (parsed) sessionStorage.setItem(KEY, parsed.id);
      else sessionStorage.removeItem(KEY);
      return parsed?.id ?? null;
    }
    return parsePatientId(sessionStorage.getItem(KEY))?.id ?? null;
  } catch {
    return parsePatientId(fromUrl)?.id ?? null;   // storage blocked: URL only
  }
}

/**
 * URLs to try, best first: the requested model, then PT_AM_1, then
 * PT_AM_0, then the legacy Patient.glb. Missing files are skipped by the loader.
 */
export function patientModelCandidates(id: string): string[] {
  const urls = [patientModelUrl(parsePatientId(id)?.id ?? DEFAULT_PATIENT_ID), patientModelUrl(DEFAULT_PATIENT_ID), patientModelUrl(STAND_IN_PATIENT_ID), LEGACY_MODEL_URL];
  return [...new Set(urls)];
}
