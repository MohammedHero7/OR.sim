/* The patient: layered clips, breathing, chest compression and shorts. */
import {
  AnimationAction, AnimationClip, AnimationMixer, BufferAttribute, BufferGeometry, LoopOnce, LoopRepeat, MathUtils, Mesh, MeshStandardMaterial, Object3D,
  SkinnedMesh, Vector3, Vector4,
} from 'three';
import { AnchorName, Anchor, AnchorFollower, Bones, collectBones, computeAnchors, skinSurfaces } from './ptRig';
import { breathVolume, type BreathPattern } from './breathing';
import type { HeldPose } from './sequences';

export const COMPRESSION_DEPTH = 0.05;
const CPR_RATE = 110;

/** Chest-down fraction through one compression; matches HandsCPR. */
export function compressionAt(phase: number): number {
  const ease = (x: number) => x * x * (3 - 2 * x);
  return phase < 0.45 ? ease(phase / 0.45) : phase < 0.95 ? 1 - ease((phase - 0.45) / 0.5) : 0;
}

interface Held { action: AnimationAction; value: number; target: number; rate: number }

export class PatientBody {
  readonly bones: Bones;
  readonly anchors: Record<AnchorName, Anchor>;
  readonly followers: Record<AnchorName, AnchorFollower>;
  private mixer: AnimationMixer;
  private clips: Map<string, AnimationClip>;
  private held = new Map<string, Held>();
  private loops = new Map<string, AnimationAction>();
  private body: SkinnedMesh | null;
  private breathIndex = -1;
  private compressIndex = -1;
  private extras: Object3D[] = [];
  private nextBlink = 2;
  private clock = 0;
  private fasciculationStart: number | null = null;
  private seizureStart: number | null = null;
  private pupils: Object3D[];
  private pupil = 1;
  breathPhase = 0;
  /** 0..1 lung volume, before depth is applied. */
  volume = 0;
  cprPhase = 0;
  breath: BreathPattern = { source: 'none', rate: 0, depth: 0, inspiration: 0.35 };
  awake = true;
  /** 0 = eyes open, 1 = shut. */
  lids = 0;
  limp = false;
  fasciculating = false;
  seizing = false;
  compressing = false;
  pupilMm = 3.5;

  /** `scene` must be in its rest pose. */
  constructor(scene: Object3D, clips: Map<string, AnimationClip>) {
    scene.updateMatrixWorld(true);
    this.clips = clips;
    this.bones = collectBones(scene);
    const skinned: SkinnedMesh[] = [];
    scene.traverse((o) => {
      if ((o as SkinnedMesh).isSkinnedMesh) {
        skinned.push(o as SkinnedMesh);
        // Bounds are computed once from the rest pose, so never cull by them.
        o.frustumCulled = false;
      }
    });
    const skin = skinned.filter((m) => /body|head/i.test(m.name));
    this.anchors = computeAnchors(this.bones, skinSurfaces(skin));
    this.followers = Object.fromEntries(
      Object.entries(this.anchors).map(([k, a]) => [k, new AnchorFollower(a)]),
    ) as Record<AnchorName, AnchorFollower>;
    this.body = skinned.find((m) => /body/i.test(m.name)) ?? null;
    const head = skinned.find((m) => /head/i.test(m.name));
    if (this.body && head) weldCollar(this.body, head);
    if (this.body) {
      this.addChestShapes(this.body);
      this.addShorts(this.body);
    }
    const teeth = skinned.find((m) => /teeth/i.test(m.name));
    if (teeth) colourMouth(teeth);
    this.pupils = [this.bones.FACIAL_L_Pupil, this.bones.FACIAL_R_Pupil].filter(Boolean);
    this.mixer = new AnimationMixer(scene);
    this.loop('ArmsRest', 1, true);
    for (const [name, rate] of [['HeadTilt', 1.4], ['SniffingPosition', 1.1], ['MouthOpen', 1.2], ['TongueSweep', 1.6], ['GoLimp', 0.55], ['EyesClosed', 2.2], ['SeizureTonic', 1.1]] as const) {
      const action = this.action(name);
      if (action) this.held.set(name, { action, value: 0, target: 0, rate });
    }
  }

  private action(name: string): AnimationAction | null {
    const clip = this.clips.get(name);
    return clip ? this.mixer.clipAction(clip) : null;
  }

  private loop(name: string, weight: number, holdEnd = false): AnimationAction | null {
    let a = this.loops.get(name) ?? null;
    if (!a) {
      a = this.action(name);
      if (!a) return null;
      a.setLoop(LoopRepeat, Infinity).play();
      if (holdEnd) {
        a.paused = true;
        a.time = a.getClip().duration;
      }
      this.loops.set(name, a);
    }
    a.setEffectiveWeight(weight);
    return a;
  }

  /** Eases the patient into a pose and keeps them there. */
  hold(poses: Partial<Record<HeldPose, number>>, immediate = false): void {
    for (const [name, value] of Object.entries(poses)) {
      const h = this.held.get(name);
      if (!h) continue;
      h.target = value;
      if (immediate) h.value = value;
    }
  }

  heldValue(name: HeldPose): number {
    return this.held.get(name)?.value ?? 0;
  }

  /** Plays a clip once, from the start, on top of everything else. */
  once(name: string): void {
    const a = this.action(name);
    if (!a) return;
    a.setLoop(LoopOnce, 1);
    a.reset().play();
  }

  update(dt: number): void {
    this.clock += dt;
    this.updateFace();
    this.updateMuscles();
    for (const [name, h] of this.held) {
      h.value += MathUtils.clamp(h.target - h.value, -h.rate * dt, h.rate * dt);
      const on = h.value > 0.001;
      if (on && !h.action.isScheduled()) h.action.play();
      h.action.paused = true;
      h.action.time = h.value * h.action.getClip().duration;
      h.action.setEffectiveWeight(on ? 1 : 0);
      if (name === 'EyesClosed' && on) this.nextBlink = Math.max(this.nextBlink, this.clock + 0.6);
    }
    this.mixer.update(dt);
    this.updateChest(dt);
    // After the mixer, which would otherwise put the scale back.
    this.pupil += (MathUtils.clamp(this.pupilMm / 3.5, 0.45, 2.1) - this.pupil) * (1 - Math.exp(-dt * 1.5));
    for (const p of this.pupils) p.scale.setScalar(this.pupil);
  }

  private updateFace(): void {
    const eyes = this.held.get('EyesClosed');
    if (eyes) eyes.target = this.lids;
    // Blinks drift further apart as the patient gets drowsy.
    if (this.awake && this.clock > this.nextBlink) {
      if ((eyes?.value ?? 0) < 0.05) this.once('Blink');
      this.nextBlink = this.clock + 2.4 + Math.random() * 3.2;
    }
  }

  private updateMuscles(): void {
    const limp = this.held.get('GoLimp');
    if (limp) limp.target = this.limp && !this.seizing ? 1 : 0;

    // Face and hands first, then trunk and legs, then it all fades.
    if (this.fasciculating) this.fasciculationStart ??= this.clock;
    else this.fasciculationStart = null;
    const f = this.fasciculationStart === null ? -1 : this.clock - this.fasciculationStart;
    const wave = (a: number, b: number, c: number, d: number) =>
      f < 0 ? 0 : MathUtils.smoothstep(f, a, b) * (1 - MathUtils.smoothstep(f, c, d));
    this.loop('FasciculationFace', wave(0, 1.5, 14, 24));
    this.loop('FasciculationArms', wave(1.5, 4, 18, 27));
    this.loop('FasciculationTrunkLegs', wave(5, 10, 21, 30));

    if (this.seizing) this.seizureStart ??= this.clock;
    else this.seizureStart = null;
    const s = this.seizureStart === null ? -1 : this.clock - this.seizureStart;
    const tonic = this.held.get('SeizureTonic');
    if (tonic) tonic.target = s < 0 ? 0 : s < 8 ? 1 : 0.55;
    const clonic = this.loop('SeizureClonic', s < 0 ? 0 : MathUtils.smoothstep(s, 6, 9));
    // From about 4 jerks a second down to 1.5.
    if (clonic) clonic.timeScale = MathUtils.lerp(1.6, 0.6, MathUtils.smoothstep(s, 10, 50));
  }

  private updateChest(dt: number): void {
    if (this.breath.rate > 0) this.breathPhase = (this.breathPhase + (dt * this.breath.rate) / 60) % 1;
    const target = this.breath.rate > 0 ? breathVolume(this.breathPhase, this.breath.inspiration) : 0;
    // Smoothing only matters when breathing stops or changes part-way through.
    this.volume += (target - this.volume) * (1 - Math.exp(-dt * 14));
    if (this.compressing) this.cprPhase = (this.cprPhase + (dt * CPR_RATE) / 60) % 1;
    const down = this.compressing ? compressionAt(this.cprPhase) : 0;
    const influence = this.body?.morphTargetInfluences;
    if (!influence) return;
    if (this.breathIndex >= 0) influence[this.breathIndex] = this.compressing ? this.volume * this.breath.depth * 0.3 : this.volume * this.breath.depth;
    if (this.compressIndex >= 0) influence[this.compressIndex] = down;
  }

  /** How far the chest wall under an anchor has moved, in metres. */
  chestShift(anchor: AnchorName, out: Vector3): Vector3 {
    out.set(0, 0, 0);
    const influence = this.body?.morphTargetInfluences;
    this.shifts[anchor]?.forEach((v, i) => out.addScaledVector(v, influence?.[i === 0 ? this.breathIndex : this.compressIndex] ?? 0));
    return out;
  }
  private shifts: Partial<Record<AnchorName, [Vector3, Vector3]>> = {};

  /**
   * Adds the "compress" shape, and a "breath" shape if the model has none, so a
   * new patient needs only the bones.
   */
  private addChestShapes(mesh: SkinnedMesh): void {
    const g = mesh.geometry;
    if (!g.userData.orChest) {
      const p = g.attributes.position;
      const s = this.anchors.sternum.position;
      const back = this.bones.spine_05.getWorldPosition(new Vector3()).y;
      const shape = (move: (x: number, z: number, front: number) => number) => {
        const out = new Float32Array(p.count * 3);
        const v = new Vector3();
        const inverse = mesh.bindMatrixInverse;
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i).applyMatrix4(mesh.bindMatrix);
          const front = MathUtils.smoothstep(v.y, back, s.y - 0.015);
          if (!front) continue;
          const lift = move(v.x - s.x, v.z - s.z, front);
          v.set(0, lift, 0).transformDirection(inverse).multiplyScalar(Math.abs(lift)).toArray(out, i * 3);
        }
        return new BufferAttribute(out, 3);
      };
      const had = mesh.morphTargetDictionary?.breath !== undefined;
      const added: [string, BufferAttribute][] = [];
      if (!had) added.push(['breath', shape((x, z, front) => 0.011 * front * Math.exp(-((x / 0.15) ** 2) - (z / 0.17) ** 2))]);
      added.push(['compress', shape((x, z, front) =>
        // Ends short of the collar, where the body mesh meets the head mesh.
        -COMPRESSION_DEPTH * front * Math.exp(-((x / 0.085) ** 2) - (z / 0.1) ** 2) * (1 - MathUtils.smoothstep(-z, 0.06, 0.112)))]);
      for (const kind of ['position', 'normal'] as const) {
        const list = g.morphAttributes[kind];
        if (kind === 'normal' && !list) continue;
        g.morphAttributes[kind] = [
          ...(list ?? []),
          ...added.map(([name, a]) => {
            const b = kind === 'position' ? a : new BufferAttribute(new Float32Array(p.count * 3), 3);
            b.name = name;
            return b;
          }),
        ];
      }
      g.morphTargetsRelative = true;
      const names = Object.keys(mesh.morphTargetDictionary ?? {});
      g.userData.orChest = [...names, ...added.map(([n]) => n)];
    }
    const names = g.userData.orChest as string[];
    mesh.morphTargetInfluences = names.map(() => 0);
    mesh.morphTargetDictionary = Object.fromEntries(names.map((n, i) => [n, i]));
    this.breathIndex = names.indexOf('breath');
    this.compressIndex = names.indexOf('compress');

    // Chest movement at each chest anchor, from the nearest skin vertex.
    const p = g.attributes.position;
    const v = new Vector3();
    for (const name of ['needle', 'padR', 'padL', 'sternum'] as const) {
      const a = this.anchors[name].position;
      let best = Infinity;
      let at = 0;
      for (let i = 0; i < p.count; i++) {
        const d = v.fromBufferAttribute(p, i).applyMatrix4(mesh.bindMatrix).distanceToSquared(a);
        if (d < best) [best, at] = [d, i];
      }
      const shift = (k: number) => {
        const d = new Vector3();
        if (k < 0) return d;
        d.fromBufferAttribute(g.morphAttributes.position[k], at);
        const size = d.length();
        return d.transformDirection(mesh.bindMatrix).multiplyScalar(size);
      };
      this.shifts[name] = [shift(this.breathIndex), shift(this.compressIndex)];
    }
  }

  /** Hospital shorts cut from the body mesh, so they fit and follow any patient. */
  private addShorts(mesh: SkinnedMesh): void {
    const g = mesh.geometry;
    const y = (n: string) => this.bones[n].getWorldPosition(new Vector3());
    const waist = y('pelvis').z - 0.05;
    const hem = MathUtils.lerp(y('thigh_l').z, y('calf_l').z, 0.55);
    const p = g.attributes.position;
    const skinIndex = g.attributes.skinIndex;
    const skinWeight = g.attributes.skinWeight;
    const names = mesh.skeleton.bones.map((b) => b.name);
    const covered = names.map((n) => /^(pelvis|spine_0[1-3]|thigh|calf)/.test(n));
    const inside = new Float32Array(p.count);
    const v = new Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(mesh.bindMatrix);
      const w = weightOn(skinIndex, skinWeight, i, covered);
      inside[i] = w < 0.5 ? -1 : Math.min(v.z - waist, hem - v.z);
    }
    const geometry = g.clone();
    geometry.morphAttributes = {};
    geometry.setAttribute('shorts', new BufferAttribute(inside, 1));
    // Only triangles that can show, so nothing else is drawn twice.
    const index: number[] = [];
    const src = g.index;
    const count = src ? src.count : p.count;
    for (let t = 0; t < count; t += 3) {
      const tri = [0, 1, 2].map((k) => (src ? src.getX(t + k) : t + k));
      if (tri.some((i) => inside[i] > 0) && tri.every((i) => inside[i] > -0.5)) index.push(...tri);
    }
    geometry.setIndex(index);
    const material = new MeshStandardMaterial({ name: 'ShortsCloth', color: '#4f8f9b', roughness: 0.92 });
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float shorts;\nvarying float vShorts;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvShorts = shorts;\ntransformed += objectNormal * (0.007 + 0.006 * smoothstep(0.05, 0.0, shorts));');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vShorts;')
        .replace('#include <color_fragment>', '#include <color_fragment>\nif (vShorts < 0.0) discard;\ndiffuseColor.rgb *= vShorts < 0.022 ? 0.8 : 1.0;');
    };
    const shorts = new SkinnedMesh(geometry, material);
    shorts.name = 'patient_shorts_cloth';
    shorts.frustumCulled = false;
    shorts.position.copy(mesh.position);
    shorts.quaternion.copy(mesh.quaternion);
    shorts.scale.copy(mesh.scale);
    shorts.bind(mesh.skeleton, mesh.bindMatrix);
    mesh.parent?.add(shorts);
    this.extras.push(shorts);
  }

  dispose(): void {
    this.mixer.stopAllAction();
    for (const p of this.pupils) p.scale.setScalar(1);
    for (const o of this.extras) {
      o.removeFromParent();
      (o as Mesh).geometry.dispose();
      ((o as Mesh).material as MeshStandardMaterial).dispose();
    }
  }
}

type Attribute = BufferGeometry['attributes'][string];
const joint = new Vector4();
const weight = new Vector4();
/** How much of a vertex's skin weight sits on the chosen bones. */
function weightOn(skinIndex: Attribute, skinWeight: Attribute, vertex: number, chosen: boolean[]): number {
  joint.fromBufferAttribute(skinIndex as BufferAttribute, vertex);
  weight.fromBufferAttribute(skinWeight as BufferAttribute, vertex);
  let w = 0;
  for (let k = 0; k < 4; k++) if (chosen[joint.getComponent(k)]) w += weight.getComponent(k);
  return w;
}

/**
 * The head and body are separate meshes that meet at the collar. Gives touching
 * vertices the same bone weights, and keeps the body's shape keys off them, so
 * no gap opens there when the neck bends or the chest moves.
 */
function weldCollar(body: SkinnedMesh, head: SkinnedMesh): void {
  if (head.geometry.userData.orWelded || body.skeleton.bones.length !== head.skeleton.bones.length) return;
  if (body.skeleton.bones.some((b, i) => b !== head.skeleton.bones[i])) return;
  head.geometry.userData.orWelded = true;
  const from = body.geometry.attributes;
  const to = head.geometry.attributes;
  const cell = (v: Vector3, dx = 0, dy = 0, dz = 0) => `${Math.round(v.x * 500) + dx},${Math.round(v.y * 500) + dy},${Math.round(v.z * 500) + dz}`;
  const grid = new Map<string, number[]>();
  const v = new Vector3();
  const u = new Vector3();
  for (let i = 0; i < from.position.count; i++) {
    const key = cell(v.fromBufferAttribute(from.position, i));
    grid.set(key, [...(grid.get(key) ?? []), i]);
  }
  for (let i = 0; i < to.position.count; i++) {
    v.fromBufferAttribute(to.position, i);
    let best = 0.0012;
    let at = -1;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      for (const j of grid.get(cell(v, dx, dy, dz)) ?? []) {
        const d = u.fromBufferAttribute(from.position, j).distanceTo(v);
        if (d < best) [best, at] = [d, j];
      }
    }
    if (at < 0) continue;
    joint.fromBufferAttribute(from.skinIndex as BufferAttribute, at);
    weight.fromBufferAttribute(from.skinWeight as BufferAttribute, at);
    to.position.setXYZ(i, from.position.getX(at), from.position.getY(at), from.position.getZ(at));
    to.skinIndex.setXYZW(i, joint.x, joint.y, joint.z, joint.w);
    to.skinWeight.setXYZW(i, weight.x, weight.y, weight.z, weight.w);
    for (const shape of body.geometry.morphAttributes.position ?? []) shape.setXYZ(at, 0, 0, 0);
  }
}

/** The mouth mesh ships plain white; colour the tongue and gums from the rig. */
function colourMouth(mesh: SkinnedMesh): void {
  const g = mesh.geometry;
  const material = mesh.material as MeshStandardMaterial;
  if (g.attributes.color || !material.isMeshStandardMaterial || material.map) return;
  const { skinIndex, skinWeight, position } = g.attributes;
  const names = mesh.skeleton.bones.map((b) => b.name);
  const tongue = names.map((n) => /Tongue/.test(n));
  const colours = new Float32Array(position.count * 3).fill(1);
  for (let i = 0; i < position.count; i++) {
    const w = weightOn(skinIndex, skinWeight, i, tongue);
    colours[i * 3 + 1] = MathUtils.lerp(1, 0.2, w);
    colours[i * 3 + 2] = MathUtils.lerp(1, 0.19, w);
    colours[i * 3] = MathUtils.lerp(1, 0.62, w);
  }
  g.setAttribute('color', new BufferAttribute(colours, 3));
  material.vertexColors = true;
  material.needsUpdate = true;
}
