/* Clinician hands: gloved hands taken from the PT body mesh, re-rigged so a
 * hand is placed by its palm and the forearm turns at the wrist. */
import * as THREE from 'three';
import { RAD, V } from './lib.mjs';

const FINGERS = ['index', 'middle', 'ring', 'pinky', 'thumb'];
const Z = V(0, 0, 1);

/** Added to the relaxed curl: [knuckle, middle, tip] in degrees. */
const RELAXED = { index: [0, 0, 0], middle: [0, 0, 0], ring: [0, 0, 0], pinky: [0, 0, 0], thumb: [0, 0, 0] };

export class Hand {
  constructor(side, glb, bones, materials) {
    this.side = side;
    this.name = side === 'l' ? 'HandL' : 'HandR';
    const pos = (n) => bones[`${n}_${side}`].getWorldPosition(V(0, 0, 0));

    // Palm frame: +Z along the fingers, -Y out of the palm.
    const wrist = pos('hand');
    const fingers = pos('middle_01').sub(wrist).normalize();
    const across = pos('index_01').sub(pos('pinky_01'));
    across.addScaledVector(fingers, -across.dot(fingers)).normalize();
    const palm = side === 'l' ? fingers.clone().cross(across) : across.clone().cross(fingers);
    const origin = wrist.clone().lerp(pos('middle_01'), 0.62).addScaledVector(palm, 0.016);
    this.frame = new THREE.Matrix4().makeBasis(palm.clone().negate().cross(fingers), palm.clone().negate(), fingers).setPosition(origin);
    const toPalm = this.frame.clone().invert();

    // Bones: palm root, forearm pivoting at the wrist, and the finger joints.
    this.bones = {};
    const bone = (key, parent, source) => {
      const b = new THREE.Bone();
      b.name = key === 'root' ? this.name : `${this.name}_${key}`;
      const world = source ? toPalm.clone().multiply(new THREE.Matrix4().compose(
        source.getWorldPosition(V(0, 0, 0)), source.getWorldQuaternion(new THREE.Quaternion()), V(1, 1, 1))) : new THREE.Matrix4();
      b.userData.bind = world;
      const local = parent ? parent.userData.bind.clone().invert().multiply(world) : world;
      local.decompose(b.position, b.quaternion, b.scale);
      parent?.add(b);
      this.bones[key] = b;
      return b;
    };
    const root = bone('root', null, null);
    const forearmSource = new THREE.Object3D();
    forearmSource.position.copy(wrist);
    forearmSource.quaternion.copy(bones[`lowerarm_${side}`].getWorldQuaternion(new THREE.Quaternion()));
    forearmSource.updateMatrixWorld();
    bone('forearm', root, forearmSource);
    for (const f of FINGERS) {
      let parent = root;
      for (let i = 1; i <= 3; i++) parent = bone(`${f}_0${i}`, parent, bones[`${f}_0${i}_${side}`]);
    }
    this.root = root;
    this.objects = Object.values(this.bones);
    this.rest = this.objects.map((b) => b.quaternion.clone());
    this.object = new THREE.Group();
    this.object.name = `${this.name}_model`;
    this.object.add(root);
    this.buildGlove(glb, toPalm, materials);
    this.buildSleeve(materials);
  }

  boneFor(name) {
    const m = new RegExp(`^(index|middle|ring|pinky|thumb)_0([123])(_half)?_${this.side}$`).exec(name);
    if (m) return `${m[1]}_0${m[2]}`;
    if (new RegExp(`^(hand|wrist_\\w+|\\w+_metacarpal)_${this.side}$`).test(name)) return 'root';
    if (new RegExp(`^lowerarm\\w*_${this.side}$`).test(name)) return 'forearm';
    return null;
  }

  buildGlove(glb, toPalm, materials) {
    const { json, accessor } = glb;
    const prim = json.meshes.find((m) => /body/.test(m.name)).primitives[0];
    const p = accessor(prim.attributes.POSITION);
    const n = accessor(prim.attributes.NORMAL);
    const joints = accessor(prim.attributes.JOINTS_0);
    const weights = accessor(prim.attributes.WEIGHTS_0);
    const index = accessor(prim.indices);
    const keys = Object.keys(this.bones);
    const target = json.skins[0].joints.map((i) => keys.indexOf(this.boneFor(json.nodes[i].name) ?? ''));
    const wristZ = this.bones.forearm.position.z;
    const map = new Map();
    const out = { position: [], normal: [], skinIndex: [], skinWeight: [], index: [] };
    const add = (i) => {
      if (map.has(i)) return map.get(i);
      const sum = new Map();
      for (let k = 0; k < 4; k++) {
        const t = target[joints[i * 4 + k]];
        if (t >= 0) sum.set(t, (sum.get(t) ?? 0) + weights[i * 4 + k]);
      }
      const total = [...sum.values()].reduce((a, b) => a + b, 0);
      const v = V(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]).applyMatrix4(toPalm);
      if (total < 0.6 || v.z < wristZ - 0.055) {
        map.set(i, -1);
        return -1;
      }
      const normal = V(n[i * 3], n[i * 3 + 1], n[i * 3 + 2]).transformDirection(toPalm);
      const id = out.position.length / 3;
      v.addScaledVector(normal, 0.0008); // glove thickness
      out.position.push(...v.toArray());
      out.normal.push(...normal.toArray());
      const top = [...sum].sort((a, b) => b[1] - a[1]).slice(0, 4);
      for (let k = 0; k < 4; k++) {
        out.skinIndex.push(top[k]?.[0] ?? 0);
        out.skinWeight.push((top[k]?.[1] ?? 0) / total);
      }
      map.set(i, id);
      return id;
    };
    for (let t = 0; t < index.length; t += 3) {
      const tri = [add(index[t]), add(index[t + 1]), add(index[t + 2])];
      if (tri.every((i) => i >= 0)) out.index.push(...tri);
    }
    this.skin(`${this.name}_glove`, out, materials.glove);
  }

  /** A gown sleeve over the forearm, closed at the elbow. */
  buildSleeve(materials) {
    const forearm = this.bones.forearm;
    const along = V(0, -1, 0).transformDirection(forearm.userData.bind); // toward the elbow
    const start = forearm.position;
    const side = V(1, 0, 0).addScaledVector(along, -along.x).normalize();
    const up = along.clone().cross(side);
    const rings = [[0.025, 0.031], [0.03, 0.034], [0.07, 0.036], [0.075, 0.041], [0.14, 0.049], [0.24, 0.057], [0.36, 0.062], [0.365, 0.001]];
    const out = { position: [], normal: [], skinIndex: [], skinWeight: [], index: [] };
    const N = 20;
    const id = Object.keys(this.bones).indexOf('forearm');
    rings.forEach(([d, r], j) => {
      for (let i = 0; i < N; i++) {
        const a = (i / N) * Math.PI * 2;
        const dir = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a) * 0.88);
        const wrinkle = j > 2 && j < 7 ? 1 + 0.035 * Math.sin(a * 3 + j * 2) : 1;
        out.position.push(...start.clone().addScaledVector(along, d).addScaledVector(dir, r * wrinkle).toArray());
        out.normal.push(...dir.clone().normalize().toArray());
        out.skinIndex.push(id, 0, 0, 0);
        out.skinWeight.push(1, 0, 0, 0);
        if (j) {
          const a0 = (j - 1) * N + i, a1 = (j - 1) * N + ((i + 1) % N), b0 = j * N + i, b1 = j * N + ((i + 1) % N);
          out.index.push(a0, a1, b0, a1, b1, b0);
        }
      }
    });
    this.skin(`${this.name}_sleeve`, out, materials.gown);
  }

  skin(name, data, material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(data.position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(data.normal, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(data.skinIndex, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(data.skinWeight, 4));
    g.setIndex(data.index);
    const mesh = new THREE.SkinnedMesh(g, material);
    mesh.name = name;
    this.skeleton ??= new THREE.Skeleton(this.objects, this.objects.map((b) => b.userData.bind.clone().invert()));
    mesh.bind(this.skeleton, new THREE.Matrix4());
    this.object.add(mesh);
  }

  /** Fingers from a pose; missing fingers stay relaxed. thumb takes [in, across, bend, tip]. */
  pose(fingers = {}) {
    this.objects.forEach((b, i) => b.quaternion.copy(this.rest[i]));
    for (const f of ['index', 'middle', 'ring', 'pinky']) {
      (fingers[f] ?? RELAXED[f]).forEach((deg, i) =>
        this.bones[`${f}_0${i + 1}`].quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(Z, -deg * RAD)));
      if (fingers.spread) {
        const k = { index: 1, middle: 0.3, ring: -0.4, pinky: -1 }[f] * fingers.spread * (this.side === 'l' ? 1 : -1);
        this.bones[`${f}_01`].quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), k * RAD));
      }
    }
    const [inward = 0, across = 0, bend = 0, tip = 0] = fingers.thumb ?? [];
    const s = this.side === 'l' ? 1 : -1;
    this.bones.thumb_01.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(across * s * RAD, 0, -inward * RAD)));
    this.bones.thumb_02.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(Z, -bend * RAD));
    this.bones.thumb_03.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(Z, -tip * RAD));
    return this;
  }

  /** Fingertip pad, in the hand's own space. */
  pad(finger) {
    this.root.position.set(0, 0, 0);
    this.root.quaternion.identity();
    this.root.updateMatrixWorld(true);
    return V(0.009, 0.017, 0).applyMatrix4(this.bones[`${finger}_03`].matrixWorld);
  }

  /** Finds the thumb pose that meets `finger` across a gap; returns a full pose. */
  pinch(fingers, gap = 0.008, finger = 'index') {
    this.pose(fingers);
    const goal = this.pad(finger);
    const best = { thumb: [0, 0, 0, 0], e: Infinity };
    const score = (thumb) => {
      this.pose({ ...fingers, thumb });
      return Math.abs(this.pad('thumb').distanceTo(goal) - gap) + 0.00004 * (Math.abs(thumb[0]) + Math.abs(thumb[1]) + Math.abs(thumb[2] - 15) + Math.abs(thumb[3] - 15));
    };
    for (let step = 24; step > 0.5; step *= 0.6) {
      for (let round = 0; round < 6; round++) {
        for (let k = 0; k < 4; k++) for (const d of [-step, step]) {
          const t = [...best.thumb];
          t[k] = Math.max([-45, -60, -20, -20][k], Math.min([60, 60, 60, 60][k], t[k] + d));
          const e = score(t);
          if (e < best.e) Object.assign(best, { thumb: t, e });
        }
      }
    }
    const pose = { ...fingers, thumb: best.thumb };
    this.pose(pose);
    const grip = this.pad('thumb').lerp(this.pad(finger), 0.5);
    return { ...pose, grip };
  }

  /**
   * Puts the hand at `at` (palm centre, or the pose's pinch point) with the
   * fingers pointing along `fingers` and the palm facing `palm`.
   * `elbow`: direction from the wrist to the elbow.
   */
  place(at, fingers, palm, { elbow, pose } = {}) {
    if (pose) this.pose(pose);
    const z = fingers.clone().normalize();
    const y = palm.clone().addScaledVector(z, -palm.dot(z)).normalize().negate();
    const m = new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z);
    this.root.quaternion.setFromRotationMatrix(m);
    this.root.position.copy(at);
    if (pose?.grip) this.root.position.sub(pose.grip.clone().applyQuaternion(this.root.quaternion));
    if (elbow) {
      const f = this.bones.forearm;
      const now = V(0, -1, 0).applyQuaternion(f.quaternion);
      const want = elbow.clone().normalize().applyQuaternion(this.root.quaternion.clone().invert());
      f.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(now, want));
    }
    return this;
  }
}

/** Blends two finger poses. */
export function mixPose(a, b, k) {
  const out = {};
  for (const f of ['index', 'middle', 'ring', 'pinky', 'thumb']) {
    const n = f === 'thumb' ? 4 : 3;
    out[f] = Array.from({ length: n }, (_, i) => (a[f]?.[i] ?? 0) * (1 - k) + (b[f]?.[i] ?? 0) * k);
  }
  out.spread = (a.spread ?? 0) * (1 - k) + (b.spread ?? 0) * k;
  if (a.grip || b.grip) out.grip = (a.grip ?? b.grip).clone().lerp(b.grip ?? a.grip, k);
  return out;
}
