/* Patient3D
 *
 * Drives the .glb baked animations from patient state:
 *
 *   • Breathing          → always plays (unless arrested), timeScale tracks
 *                          respiratoryRate. Bronchospasm halves amplitude.
 *
 *   • ClosingEye         → plays forward when BIS ≤ 70 or arrested,
 *                          reversed when waking back up.
 *
 *   • MouthOpenHeadUp    → fires once on the rising edge of an in-progress
 *                          intubation (an 'intubate' AirwayIntervention whose
 *                          onset hasn't elapsed). Holds last frame.
 *
 *   • MouthOpenHeadDown  → fires once on the rising edge of isIntubated
 *                          becoming true (i.e. the ETT is now secured →
 *                          mouth closes around the tube, head returns).
 *                          Re-intubation after extubation re-triggers it.
 *
 * Plus procedural pieces that aren't worth baking:
 *
 *   • Skin colour smoothly lerps toward the target hex instead of snapping.
 *   • Fasciculations add a small per-frame tremor on the whole rig.
 *
 * To enable the 3D model: open Patient.blend, push each action to its own NLA
 * track, mute every track, then File → Export → glTF 2.0 with
 *   • Animation → Mode: "NLA Tracks"
 *   • Animation → Use Current Frame: off
 *   • Always Sample Animations: on
 *   • Shape Keys + Skinning: on
 * Save as public/patient/Patient.glb.
 */

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { Environment, useAnimations } from '@react-three/drei';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { AnimationAction, Color, LoopOnce, PerspectiveCamera } from 'three';
import { useSim } from '../../context/SimulationContext';
import type { PatientState } from '../../types';

const PRIMARY_MODEL_URL = '/patient/Patient.glb';
const FALLBACK_MODEL_URL = 'https://github.com/MohammedHero7/OR.sim/releases/download/Patients/Patient.glb';

// Match Blender clip names case-insensitively so re-export ".001" suffixes are
// tolerated. If you rename clips in Blender, update only these regexes.
const CLIP_PATTERNS = {
  breathing: /breath/i,
  closingEye: /clos.*eye|eye.*clos/i,
  mouthOpenUp: /mouth.*open.*up|up.*mouth/i,
  mouthOpenDown: /mouth.*open.*down|down.*mouth/i,
};

// Resting respiratory rate the Breathing clip was authored at — used to scale
// playback speed (e.g. rr=24 → 2× speed if BASE_RR=12). Change this if you
// keyframed the breath cycle at a different rate in Blender.
const BASE_RR = 12;

// ─── 3D mesh + animation driver ─────────────────────────────────────────────
function PatientMesh({
  state,
  elapsedSeconds,
  skinHex,
  modelUrl,
}: {
  state: PatientState;
  elapsedSeconds: number;
  skinHex: string;
  modelUrl: string;
}) {
  const gltf = useLoader(GLTFLoader, modelUrl);
  const { set, size } = useThree();
  const { actions, names } = useAnimations(gltf.animations, gltf.scene);

  // Resolve clips once. Missing clips stay null and their effects no-op.
  const clips = useMemo(() => {
    const find = (re: RegExp): AnimationAction | null => {
      const hit = names.find((n) => re.test(n));
      return hit ? actions[hit] ?? null : null;
    };
    return {
      breathing: find(CLIP_PATTERNS.breathing),
      closingEye: find(CLIP_PATTERNS.closingEye),
      mouthOpenUp: find(CLIP_PATTERNS.mouthOpenUp),
      mouthOpenDown: find(CLIP_PATTERNS.mouthOpenDown),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actions, names.join('|')]);

  // Skin meshes (everything that isn't internal anatomy) — for colour tinting.
  const skinMeshes = useMemo(() => {
    const out: any[] = [];
    const internalRe = /(teeth|tongue|eyebrow|eyelash|eye0|eyeball|gum|skull)/i;
    gltf.scene.traverse((obj: any) => {
      if (!obj.isMesh || !obj.material || !('color' in obj.material)) return;
      const n = obj.name || '';
      const m = obj.material.name || '';
      if (!internalRe.test(n) && !internalRe.test(m)) out.push(obj);
    });
    return out;
  }, [gltf]);

  // Remember scene rest position for tremor.
  const restPos = useRef({ x: gltf.scene.position.x, y: gltf.scene.position.y });

  // ── (1) Breathing ────────────────────────────────────────────────────────
  useEffect(() => {
    const a = clips.breathing;
    if (!a) return;

    if (state.isArrested) {
      a.fadeOut(0.4);
      return;
    }
    if (!a.isRunning()) {
      a.reset().setEffectiveWeight(1).fadeIn(0.4).play();
    }
    const rr = (state as any).respiratoryRate ?? (state.isIntubated ? 12 : 14);
    a.timeScale = Math.max(0.1, rr / BASE_RR);
    a.setEffectiveWeight(state.isBronchospasm ? 0.5 : 1);
  }, [clips.breathing, state.isArrested, state.isBronchospasm, state.isIntubated,
      (state as any).respiratoryRate]);

  // ── (2) ClosingEye — forward to close, reversed to reopen ───────────────
  const eyesClosedRef = useRef(false);
  useEffect(() => {
    const a = clips.closingEye;
    if (!a) return;
    const shouldBeClosed = state.bis <= 70 || state.isArrested;
    if (shouldBeClosed === eyesClosedRef.current) return;
    eyesClosedRef.current = shouldBeClosed;

    a.setLoop(LoopOnce, 1);
    a.clampWhenFinished = true;
    a.timeScale = shouldBeClosed ? 1 : -1;
    if (!shouldBeClosed) a.time = a.getClip().duration;
    a.paused = false;
    a.play();
  }, [clips.closingEye, state.bis, state.isArrested]);

  // ── (3) Intubation gesture clips ────────────────────────────────────────
  // Derived from the airwayInterventions queue exactly the way the physiology
  // engine reads it: an 'intubate' intervention is "in progress" while
  // elapsed-startTime < onset. Works for both successful (3s) and failed (1s)
  // attempts; in the failed case MouthOpenHeadUp fires but MouthOpenHeadDown
  // never does, which leaves the patient mid-laryngoscopy. Correct.
  const intubating = useMemo(
    () =>
      (state.airwayInterventions ?? []).some(
        (iv: any) =>
          iv.type === 'intubate' &&
          elapsedSeconds - iv.startTime < (iv.onset ?? 1),
      ),
    [state.airwayInterventions, elapsedSeconds],
  );

  useOneShotOnRise(clips.mouthOpenUp, intubating);
  useOneShotOnRise(clips.mouthOpenDown, state.isIntubated);

  // ── Per-frame: colour lerp + fasciculation tremor ───────────────────────
  const targetColor = useRef(new Color(skinHex));
  const colorInitialised = useRef(false);
  useEffect(() => { targetColor.current.set(skinHex); }, [skinHex]);

  useFrame((_, delta) => {
    if (!colorInitialised.current) {
      skinMeshes.forEach((m) => m.material.color.copy(targetColor.current));
      colorInitialised.current = true;
    } else {
      const k = Math.min(1, delta * 2); // ~0.5s to reach target
      skinMeshes.forEach((m) => m.material.color.lerp(targetColor.current, k));
    }

    if (state.fasciculations) {
      const j = 0.0015;
      gltf.scene.position.x = restPos.current.x + (Math.random() - 0.5) * j;
      gltf.scene.position.y = restPos.current.y + (Math.random() - 0.5) * j;
    } else {
      gltf.scene.position.x += (restPos.current.x - gltf.scene.position.x) * 0.2;
      gltf.scene.position.y += (restPos.current.y - gltf.scene.position.y) * 0.2;
    }
  });

  // Use the camera baked into the .glb. Clamp near plane to stop the teeth /
  // skull / eyes z-fighting through the skin.
  useEffect(() => {
    const cam = gltf.cameras?.[0] as PerspectiveCamera | undefined;
    if (!cam) return;
    cam.aspect = size.width / Math.max(size.height, 1);
    if (cam.near < 0.1) cam.near = 0.1;
    cam.updateProjectionMatrix();
    set({ camera: cam });
  }, [gltf, set, size.width, size.height]);

  return <primitive object={gltf.scene} />;
}

// Plays an action once on the rising edge of `active`. Forward-only — does
// nothing on the falling edge (the paired clip handles the return).
function useOneShotOnRise(action: AnimationAction | null, active: boolean) {
  const prev = useRef(false);
  useEffect(() => {
    if (!action) return;
    const rising = active && !prev.current;
    prev.current = active;
    if (rising) {
      action.setLoop(LoopOnce, 1);
      action.clampWhenFinished = true;
      action.timeScale = 1;
      action.reset().play();
    }
  }, [action, active]);
}

// ─── Top-level component ────────────────────────────────────────────────────
export default function Patient3D({ className }: { className?: string }) {
  const { patientState: s, elapsedSeconds } = useSim();
  const [modelUrl, setModelUrl] = useState<string>(FALLBACK_MODEL_URL);
  const [isLoading, setIsLoading] = useState(true);

  const skinHex = skinColor(s);

  // Try to load primary model, fall back to release URL if it fails
  useEffect(() => {
    let cancelled = false;

    const tryLoadModel = async () => {
      try {
        const response = await fetch(PRIMARY_MODEL_URL, { method: 'HEAD' });
        if (!cancelled) {
          if (response.ok) {
            setModelUrl(PRIMARY_MODEL_URL);
          } else {
            setModelUrl(FALLBACK_MODEL_URL);
          }
          setIsLoading(false);
        }
      } catch {
        if (!cancelled) {
          setModelUrl(FALLBACK_MODEL_URL);
          setIsLoading(false);
        }
      }
    };

    tryLoadModel();
    return () => { cancelled = true; };
  }, []);

  if (isLoading) {
    return <div className={className} style={{ width: '100%', height: '100%' }} />;
  }

  return (
    <div className={className} style={{ width: '100%', height: '100%' }}>
      <Canvas>
        <ambientLight intensity={0.6} />
        <directionalLight position={[3, 4, 2]} intensity={0.9} />
        <Suspense fallback={null}>
          <PatientMesh state={s} elapsedSeconds={elapsedSeconds} skinHex={skinHex} modelUrl={modelUrl} />
          <Environment preset="studio" />
        </Suspense>
      </Canvas>
    </div>
  );
}

// ─── Skin-colour helper ─────────────────────────────────────────────────────
function skinColor(s: PatientState): string {
  const cyanosis = clamp01(s.cyanosis);
  const pallor = clamp01(s.pallor);
  const flushing = clamp01(s.flushing);

  const r = Math.round(232 - pallor * 60 + flushing * 20 - cyanosis * 60);
  const g = Math.round(196 - pallor * 40 - cyanosis * 30 - flushing * 10);
  const b = Math.round(176 - pallor * 30 + cyanosis * 60 - flushing * 30);

  const toHex = (c: number) => Math.max(0, Math.min(255, c)).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

// ─── 2D SVG fallback (unchanged) ────────────────────────────────────────────
function PatientSVGFallback({
  className,
  state: s,
  skinHex,
}: {
  className?: string;
  state: PatientState;
  skinHex: string;
}) {
  return (
    <div
      className={className}
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 12,
      }}
    >
      <svg viewBox="0 0 160 320" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">
        <rect x="6" y="280" width="148" height="14" rx="4" fill="#3b3f47" />
        <rect x="14" y="50" width="132" height="232" rx="14" fill="#1f2937" opacity="0.18" />
        <rect x="20" y="56" width="120" height="220" rx="10" fill="#e5e7eb" />
        <ellipse cx="80" cy="60" rx="40" ry="10" fill="#cbd5e1" />
        <circle cx="80" cy="58" r="22" fill={skinHex} stroke="#7a5f4a" strokeWidth="0.5" />
        {s.bis > 70 ? (
          <>
            <circle cx="72" cy="56" r="2" fill="#222" />
            <circle cx="88" cy="56" r="2" fill="#222" />
          </>
        ) : (
          <>
            <line x1="69" y1="56" x2="75" y2="56" stroke="#666" strokeWidth="1.4" strokeLinecap="round" />
            <line x1="85" y1="56" x2="91" y2="56" stroke="#666" strokeWidth="1.4" strokeLinecap="round" />
          </>
        )}
        {s.isIntubated ? (
          <>
            <rect x="76" y="68" width="8" height="20" rx="2" fill="#fef3c7" stroke="#92400e" />
            <rect x="76" y="84" width="8" height="6" fill="#fbbf24" />
          </>
        ) : s.isMasked ? (
          <ellipse cx="80" cy="72" rx="14" ry="8" fill="#dbeafe" stroke="#1e40af" strokeWidth="0.8" opacity="0.9" />
        ) : (
          <line x1="74" y1="68" x2="86" y2="68" stroke="#7a5f4a" strokeWidth="1.2" strokeLinecap="round" />
        )}
        <rect x="72" y="78" width="16" height="14" fill={skinHex} />
        <path d="M40 92 L120 92 L130 200 L30 200 Z" fill="#bfdbfe" stroke="#1d4ed8" strokeWidth="0.5" opacity="0.85" />
        <rect x="20" y="96" width="22" height="100" rx="8" fill={skinHex} />
        <rect x="118" y="96" width="22" height="100" rx="8" fill={skinHex} />
        <circle cx="31" cy="200" r="9" fill={skinHex} />
        <circle cx="129" cy="200" r="9" fill={skinHex} />
        <rect x="32" y="200" width="96" height="80" rx="6" fill="#cbd5e1" />
        <ellipse cx="60" cy="284" rx="9" ry="5" fill={skinHex} />
        <ellipse cx="100" cy="284" rx="9" ry="5" fill={skinHex} />
        {s.isArrested && (
          <text x="80" y="160" fontSize="14" textAnchor="middle" fill="#dc2626" fontWeight="bold">ARREST</text>
        )}
        {s.fasciculations && (
          <text x="80" y="180" fontSize="9" textAnchor="middle" fill="#ea580c">fasciculations</text>
        )}
        {s.isBronchospasm && (
          <text x="80" y="120" fontSize="9" textAnchor="middle" fill="#b91c1c">↑PIP</text>
        )}
        {s.isLaryngospasm && (
          <text x="80" y="86" fontSize="9" textAnchor="middle" fill="#b91c1c">laryngospasm</text>
        )}
        {s.sweating && (
          <>
            <circle cx="68" cy="48" r="1.5" fill="#60a5fa" opacity="0.8" />
            <circle cx="92" cy="50" r="1.5" fill="#60a5fa" opacity="0.8" />
          </>
        )}
      </svg>
    </div>
  );
}
