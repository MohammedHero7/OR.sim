/* React Three Fiber binding for clinicalSkin.ts.
 *
 *   const skin = useClinicalSkin(gltf.scene, clinicalSkinFromPatient(state));
 *
 * Installs the patch once per scene, eases toward the given signs every
 * frame, and restores the original materials on unmount. Safe under
 * React.StrictMode (install → dispose → install).
 */

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Object3D } from 'three';
import {
  CLINICAL_SIGNS,
  installClinicalSkin,
  type ClinicalSkinController,
  type ClinicalSkinOptions,
  type ClinicalSkinState,
} from './clinicalSkin';

export function useClinicalSkin(
  scene: Object3D | null | undefined,
  signs: Partial<ClinicalSkinState>,
  /** Read when the scene is installed; changing it later has no effect. */
  options?: ClinicalSkinOptions,
): ClinicalSkinController | null {
  const [controller, setController] = useState<ClinicalSkinController | null>(null);
  const latest = useRef({ signs, options });
  latest.current = { signs, options };

  // Layout effect: patch before the first frame is drawn, show the current
  // state immediately (no fade-in from neutral on mount).
  useLayoutEffect(() => {
    if (!scene) return;
    const c = installClinicalSkin(scene, latest.current.options);
    c.setImmediate(latest.current.signs);
    setController(c);
    return () => {
      c.dispose();
      setController((prev) => (prev === c ? null : prev));
    };
  }, [scene]);

  const key = CLINICAL_SIGNS.map((k) => (signs[k] ?? 0).toFixed(3)).join('|');
  useEffect(() => {
    controller?.setTarget(latest.current.signs);
  }, [controller, key]);

  useFrame((_, delta) => controller?.update(delta));

  return controller;
}
