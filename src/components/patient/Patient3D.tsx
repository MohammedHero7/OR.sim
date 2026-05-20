/* Patient3D
 *
 * Tries to render a real 3D manikin loaded from /patient/Patient.glb. If the
 * model isn't available (file missing, fetch error, decode error), falls back
 * to a 2D SVG silhouette so the UI keeps working.
 *
 * To enable the 3D model: open Patient.blend in Blender and export to glTF
 * (File → Export → glTF 2.0 (.glb)) into public/patient/Patient.glb.
 *
 * The skin colour, mouth/airway gear and arrest/spasm overlays are driven by
 * the live patient state so the avatar communicates clinical status even
 * before the 3D mesh has loaded.
 */

import { Suspense, useEffect, useState } from 'react';
import { Canvas, useLoader, useThree } from '@react-three/fiber';
import { Environment } from '@react-three/drei';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { PerspectiveCamera } from 'three';
import { useSim } from '../../context/SimulationContext';
import type { PatientState } from '../../types';

const PATIENT_MODEL_URL = '/patient/Patient.glb';

// ─── 3D mesh loader ─────────────────────────────────────────────────────────
function PatientMesh({ skinHex }: { skinHex: string }) {
  const gltf = useLoader(GLTFLoader, PATIENT_MODEL_URL);
  const { set, size } = useThree();

  // Tint ONLY the main body/skin mesh material toward the current skin colour.
  // This avoids altering the color properties of teeth, eyes, and eyebrows.
  useEffect(() => {
    gltf.scene.traverse((obj: any) => {
      if (obj.isMesh && obj.material && 'color' in obj.material) {
        const meshName = (obj.name || '').toLowerCase();
        const matName = (obj.material.name || '').toLowerCase();

        // Check if this specific node belongs to internal structures or accessories
        const isInternalStructure = 
          meshName.includes('teeth') || 
          meshName.includes('tongue') || 
          meshName.includes('eyebrow') || 
          meshName.includes('eyelash') ||
          meshName.includes('eye0') ||
          matName.includes('teeth') ||
          matName.includes('tongue') ||
          matName.includes('eyebrow') ||
          matName.includes('eyelash');

        // Only tint if it's the actual human body skin mesh
        if (!isInternalStructure) {
          try { 
            // Setting a valid hex string directly resolves the white washout issue
            obj.material.color.set(skinHex); 
          } catch { 
            /* not a colour material */ 
          }
        }
      }
    });
  }, [gltf, skinHex]);

  // Use the camera baked into the .glb as the active camera. This is the same
  // view you set up in Blender — no orbit controls, no user-driven movement.
  useEffect(() => {
    const cam = gltf.cameras?.[0] as PerspectiveCamera | undefined;
    if (!cam) return;
    cam.aspect = size.width / Math.max(size.height, 1);
    cam.updateProjectionMatrix();
    set({ camera: cam });
  }, [gltf, set, size.width, size.height]);

  return <primitive object={gltf.scene} />;
}

// ─── Top-level component ────────────────────────────────────────────────────
export default function Patient3D({ className }: { className?: string }) {
  const { patientState: s } = useSim();
  const [modelMissing, setModelMissing] = useState(false);

  const skinHex = skinColor(s);

  // HEAD request to check the model exists before trying to render the Canvas;
  // avoids a noisy 404 + suspense error every render when the file isn't there.
  useEffect(() => {
    let cancelled = false;
    fetch(PATIENT_MODEL_URL, { method: 'HEAD' })
      .then((r) => { if (!cancelled && !r.ok) setModelMissing(true); })
      .catch(() => { if (!cancelled) setModelMissing(true); });
    return () => { cancelled = true; };
  }, []);

  if (modelMissing) {
    return <PatientSVGFallback className={className} state={s} skinHex={skinHex} />;
  }

  return (
    <div className={className} style={{ width: '100%', height: '100%' }}>
      <Canvas>
        <ambientLight intensity={0.6} />
        <directionalLight position={[3, 4, 2]} intensity={0.9} />
        <Suspense fallback={null}>
          <PatientMesh skinHex={skinHex} />
          <Environment preset="studio" />
        </Suspense>
      </Canvas>
    </div>
  );
}

// ─── Skin-colour helper (Generates clean #HEX string for Three.js compatibility) ───
function skinColor(s: PatientState): string {
  const cyanosis = clamp01(s.cyanosis);
  const pallor = clamp01(s.pallor);
  const flushing = clamp01(s.flushing);
  
  const r = Math.round(232 - pallor * 60 + flushing * 20 - cyanosis * 60);
  const g = Math.round(196 - pallor * 40 - cyanosis * 30 - flushing * 10);
  const b = Math.round(176 - pallor * 30 + cyanosis * 60 - flushing * 30);
  
  // Converts standard RGB numbers cleanly into a fallback #RRGGBB format
  const toHex = (c: number) => Math.max(0, Math.min(255, c)).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

// ─── 2D SVG fallback (kept from the previous implementation) ────────────────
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
