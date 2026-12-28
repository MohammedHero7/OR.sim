/* A patient on the PT skeleton, with every animation. Any GLB whose bones have
 * the PT names works here as it is. */
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { PMREMGenerator, type AnimationClip, type Group, type MeshStandardMaterial, type PerspectiveCamera } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { PatientState } from '../../../types';
import { drugLabel } from '../../../data/drugLabels';
import { getMedById } from '../../../data/pharmacology';
import { PATIENT_CLIPS_URL, PROPS_URL, toAdditive } from './clips';
import { ORStage, type ViewChoice } from './ORStage';

/** Drugs that are breathed in or run as fluid have no syringe. */
function syringeColour(drug: string): string | null {
  const med = getMedById(drug);
  if (!med || ['volatile', 'bronchodilator', 'fluid'].includes(med.category)) return null;
  return drugLabel(drug).color;
}

/** How strongly skin and equipment reflect the room; full strength washes them out. */
const REFLECTION = 0.45;

/** Reflections made in the browser, so the patient never depends on another
 *  site being reachable. */
function useRoomLight(objects: Group[]) {
  const gl = useThree((s) => s.gl);
  const root = useThree((s) => s.scene);
  useLayoutEffect(() => {
    const generator = new PMREMGenerator(gl);
    const target = generator.fromScene(new RoomEnvironment());
    const before = root.environment;
    root.environment = target.texture;
    return () => {
      root.environment = before;
      target.dispose();
      generator.dispose();
    };
  }, [gl, root]);
  useLayoutEffect(() => {
    for (const o of objects) o.traverse((m) => {
      const material = (m as { material?: MeshStandardMaterial }).material;
      if (material && 'envMapIntensity' in material) material.envMapIntensity = REFLECTION;
    });
  }, [objects]);
}

export default function PTPatient({ scene, state, view, onStage }: {
  scene: Group;
  state: PatientState;
  view: ViewChoice;
  onStage?: (stage: ORStage | null) => void;
}) {
  const [clipFile, props] = useLoader(GLTFLoader, [PATIENT_CLIPS_URL, PROPS_URL]);
  const clips = useMemo(() => toAdditive(clipFile.animations as AnimationClip[], clipFile.scene), [clipFile]);
  useRoomLight(useMemo(() => [scene, props.scene], [scene, props]));
  const stage = useRef<ORStage | null>(null);
  const latest = useRef(state);
  latest.current = state;
  const add = useThree((s) => s.scene);
  const gl = useThree((s) => s.gl);

  useLayoutEffect(() => {
    gl.localClippingEnabled = true;
    const s = new ORStage(scene, clips, props.scene, props.animations);
    s.labelColour = syringeColour;
    stage.current = s;
    add.add(s.root);
    onStage?.(s);
    return () => {
      add.remove(s.root);
      s.dispose();
      stage.current = null;
      onStage?.(null);
    };
  }, [scene, clips, props, add, gl, onStage]);

  useEffect(() => {
    if (stage.current) stage.current.view = view;
  }, [view]);

  useFrame(({ camera, size }, delta) => {
    const s = stage.current;
    if (!s) return;
    s.sync(latest.current);
    // A hidden tab can hand back one huge step; never skip past an action.
    s.update(Math.min(delta, 0.1), camera as PerspectiveCamera, size.width / Math.max(size.height, 1));
  });

  return (
    <>
      <ambientLight intensity={0.6} />
      <directionalLight position={[3, 4, 2]} intensity={0.9} />
      <directionalLight position={[-2, 3, -3]} intensity={0.7} />
      <primitive object={scene} />
    </>
  );
}
