/* PT rig: what every patient with the PT skeleton has in common.
 *
 * Works out, from bones and skin alone, where equipment belongs on a patient
 * (mouth, sternum, needle site …), so new PT patients need no setup. Also used
 * by tools/animations/build-props.mjs, so keep this file free of app imports.
 */
import { Bone, Matrix4, Object3D, Quaternion, SkinnedMesh, Vector3 } from 'three';

export type AnchorName = 'mouth' | 'neck' | 'sternum' | 'needle' | 'padR' | 'padL' | 'iv' | 'room';

export interface Anchor {
  /** Rest position in the patient's space (face up, +Y up, -Z toward the head). */
  position: Vector3;
  /** Bone the anchor travels with; null stays with the table. */
  bone: Bone | null;
}

const REQUIRED = [
  'pelvis', 'spine_03', 'spine_04', 'spine_05', 'neck_01', 'neck_02', 'head', 'clavicle_l', 'upperarm_l', 'upperarm_r',
  'hand_l', 'thigh_l', 'calf_l', 'FACIAL_C_Jaw', 'FACIAL_C_LipUpper', 'FACIAL_C_LipLower',
] as const;

export type Bones = Record<string, Bone>;

export function collectBones(scene: Object3D): Bones {
  const bones: Bones = {};
  scene.traverse((o) => {
    if ((o as Bone).isBone) bones[o.name] = o as Bone;
  });
  return bones;
}

export function isPtRig(bones: Bones): boolean {
  return REQUIRED.every((n) => bones[n]);
}

export interface SkinSurface {
  position: ArrayLike<number>;
  index: ArrayLike<number>;
}

/** Skin meshes in rest-pose patient space. */
export function skinSurfaces(meshes: SkinnedMesh[]): SkinSurface[] {
  return meshes.map((m) => {
    const source = m.geometry.attributes.position;
    const position = new Float32Array(source.count * 3);
    const v = new Vector3();
    for (let i = 0; i < source.count; i++) v.fromBufferAttribute(source, i).applyMatrix4(m.bindMatrix).toArray(position, i * 3);
    return { position, index: m.geometry.index ? m.geometry.index.array : Array.from({ length: source.count }, (_, i) => i) };
  });
}

/** Height of the skin's upper surface at (x, z), or `fallback` off the body. */
export function surfaceHeight(surfaces: SkinSurface[], x: number, z: number, fallback: number): number {
  let best = -Infinity;
  for (const { position: p, index } of surfaces) {
    for (let t = 0; t < index.length; t += 3) {
      const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3;
      const ax = p[a] - x, az = p[a + 2] - z, bx = p[b] - x, bz = p[b + 2] - z, cx = p[c] - x, cz = p[c + 2] - z;
      if ((ax > 0 && bx > 0 && cx > 0) || (ax < 0 && bx < 0 && cx < 0)) continue;
      const u = bx * cz - cx * bz, v = cx * az - ax * cz, w = ax * bz - bx * az;
      if ((u < 0 || v < 0 || w < 0) && (u > 0 || v > 0 || w > 0)) continue;
      const area = u + v + w;
      if (Math.abs(area) < 1e-12) continue;
      best = Math.max(best, (u * p[a + 1] + v * p[b + 1] + w * p[c + 1]) / area);
    }
  }
  return best > -Infinity ? best : fallback;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Call with the patient in the rest pose. */
export function computeAnchors(bones: Bones, surfaces: SkinSurface[]): Record<AnchorName, Anchor> {
  const at = (n: string) => bones[n].getWorldPosition(new Vector3());
  const shoulder = at('upperarm_l');
  const chest = at('spine_05');
  const belly = at('spine_04');
  const collar = at('clavicle_l').z;
  const neck = at('neck_01');
  const onSkin = (x: number, z: number) => new Vector3(x, surfaceHeight(surfaces, x, z, chest.y + 0.1), z);
  return {
    mouth: { position: at('FACIAL_C_LipUpper').lerp(at('FACIAL_C_LipLower'), 0.5), bone: bones.head },
    // Cricothyroid membrane: just below the angle between jaw and neck.
    neck: { position: onSkin(0, lerp(neck.z, at('neck_02').z, 0.1)), bone: bones.neck_01 },
    // Lower half of the sternum.
    sternum: { position: onSkin(0, lerp(chest.z, belly.z, 0.45)), bone: bones.spine_04 },
    // Second intercostal space, right midclavicular line.
    needle: { position: onSkin(-0.42 * shoulder.x, lerp(collar, chest.z, 0.8)), bone: bones.spine_05 },
    padR: { position: onSkin(-0.5 * shoulder.x, lerp(collar, chest.z, 1.1)), bone: bones.spine_05 },
    padL: { position: onSkin(0.72 * shoulder.x, lerp(chest.z, belly.z, 1.2)), bone: bones.spine_03 },
    // Injection port, hanging beside the left upper arm.
    iv: { position: new Vector3(shoulder.x + 0.17, shoulder.y + 0.05, lerp(shoulder.z, at('hand_l').z, 0.22)), bone: null },
    room: { position: new Vector3(), bone: null },
  };
}

/** Follows an anchor's bone; keeps world axes in the rest pose. */
export class AnchorFollower {
  private offset = new Matrix4();
  readonly matrix = new Matrix4();
  private scale = new Vector3();
  readonly anchor: Anchor;
  constructor(anchor: Anchor) {
    this.anchor = anchor;
    this.matrix.setPosition(anchor.position);
    if (anchor.bone) this.offset.copy(anchor.bone.matrixWorld).invert().multiply(this.matrix);
  }
  update(p: Vector3, q: Quaternion): void {
    if (this.anchor.bone) this.matrix.multiplyMatrices(this.anchor.bone.matrixWorld, this.offset);
    this.matrix.decompose(p, q, this.scale);
  }
}
