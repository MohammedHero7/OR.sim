/* Shared helpers for the animation builders: read a GLB skeleton, bake poses
 * into keyframes, and write a GLB. Plain Node + three, no Blender needed. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const FPS = 30;
export const RAD = Math.PI / 180;
export const V = (x, y, z) => new THREE.Vector3(x, y, z);

// GLTFExporter expects a browser FileReader.
globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((b) => {
      this.result = b;
      this.onloadend?.();
    });
  }
};

const ARRAYS = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

/** Minimal GLB reader (uncompressed files only): JSON plus accessor access. */
export function readGlb(file) {
  const data = fs.readFileSync(path.resolve(ROOT, file));
  const jsonLength = data.readUInt32LE(12);
  const json = JSON.parse(data.subarray(20, 20 + jsonLength).toString('utf8'));
  const bin = data.subarray(28 + jsonLength);
  const accessor = (index) => {
    const a = json.accessors[index];
    const n = WIDTH[a.type];
    const Arr = ARRAYS[a.componentType];
    const out = new Arr(a.count * n);
    if (a.bufferView === undefined) return out;
    const view = json.bufferViews[a.bufferView];
    const start = bin.byteOffset + (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const stride = view.byteStride ?? n * Arr.BYTES_PER_ELEMENT;
    for (let i = 0; i < a.count; i++) {
      const at = start + i * stride;
      out.set(new Arr(bin.buffer.slice(at, at + n * Arr.BYTES_PER_ELEMENT)), i * n);
    }
    return out;
  };
  return { json, accessor };
}

/** The model's node tree as three objects, keyed by name, in its rest pose. */
export function loadSkeleton(glb) {
  const { json } = glb;
  const joints = new Set(json.skins.flatMap((s) => s.joints));
  const nodes = json.nodes.map((n, i) => {
    const o = joints.has(i) ? new THREE.Bone() : new THREE.Object3D();
    o.name = n.name;
    if (n.translation) o.position.fromArray(n.translation);
    if (n.rotation) o.quaternion.fromArray(n.rotation).normalize();
    if (n.scale) o.scale.fromArray(n.scale);
    return o;
  });
  json.nodes.forEach((n, i) => n.children?.forEach((c) => nodes[i].add(nodes[c])));
  const scene = new THREE.Group();
  json.scenes[0].nodes.forEach((i) => scene.add(nodes[i]));
  scene.updateMatrixWorld(true);
  const bones = Object.fromEntries(nodes.filter((o) => o.isBone).map((b) => [b.name, b]));
  return { scene, nodes, bones, joints: json.skins[0].joints.map((i) => nodes[i]) };
}

/** Rotates a bone about an axis given in world space, pivoting at the bone. */
export function rotateWorld(bone, axis, degrees) {
  bone.parent.updateWorldMatrix(true, false);
  const parent = bone.parent.getWorldQuaternion(new THREE.Quaternion());
  const turn = new THREE.Quaternion().setFromAxisAngle(axis.clone().normalize(), degrees * RAD);
  bone.quaternion.premultiply(parent.clone().invert().multiply(turn).multiply(parent));
}

export const clamp01 = (x) => Math.min(1, Math.max(0, x));
/** 0 → 1 between a and b, easing in and out. */
export const ease = (t, a = 0, b = 1) => {
  const x = clamp01((t - a) / (b - a));
  return x * x * (3 - 2 * x);
};

/** Drops keys that linear interpolation reproduces within `tolerance`. */
function reduceKeys(times, values, n, tolerance) {
  const keep = new Set([0, times.length - 1]);
  const split = (a, b) => {
    let worst = tolerance;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const f = (times[i] - times[a]) / (times[b] - times[a]);
      let e = 0;
      for (let k = 0; k < n; k++) e = Math.max(e, Math.abs(values[a * n + k] * (1 - f) + values[b * n + k] * f - values[i * n + k]));
      if (e > worst) [worst, at] = [e, i];
    }
    if (at < 0) return;
    keep.add(at);
    split(a, at);
    split(at, b);
  };
  split(0, times.length - 1);
  const idx = [...keep].sort((a, b) => a - b);
  return [idx.map((i) => times[i]), idx.flatMap((i) => [...values.slice(i * n, i * n + n)])];
}

/**
 * Samples `pose(t)` at FPS and returns a clip holding only what moved.
 * `objects` are reset to their current transform before every sample, so
 * `pose` always starts from rest.
 */
export function bake(name, duration, objects, pose, { keepStill = false } = {}) {
  const rest = objects.map((o) => ({ p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone(), m: o.morphTargetInfluences?.slice() }));
  const reset = () => objects.forEach((o, i) => {
    o.position.copy(rest[i].p);
    o.quaternion.copy(rest[i].q);
    o.scale.copy(rest[i].s);
    if (rest[i].m) o.morphTargetInfluences.splice(0, rest[i].m.length, ...rest[i].m);
  });
  const frames = Math.max(1, Math.round(duration * FPS));
  const times = Array.from({ length: frames + 1 }, (_, i) => (i / frames) * duration);
  const rec = objects.map((o) => ({ p: [], q: [], s: [], m: o.morphTargetInfluences ? [] : null, last: null }));
  for (const t of times) {
    reset();
    pose(t);
    objects.forEach((o, i) => {
      const r = rec[i];
      const q = o.quaternion.clone();
      if (r.last && r.last.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      r.last = q;
      r.p.push(...o.position.toArray());
      r.q.push(...q.toArray());
      r.s.push(...o.scale.toArray());
      if (r.m) r.m.push(...o.morphTargetInfluences);
    });
  }
  reset();
  const tracks = [];
  const add = (Track, target, values, n, base, tolerance) => {
    const moved = values.some((v, i) => Math.abs(v - base[i % n]) > tolerance);
    const flipped = n === 4 && !moved ? false : moved;
    if (!flipped && !keepStill) return;
    const [ts, vs] = reduceKeys(times, values, n, tolerance);
    tracks.push(new Track(target, ts, vs));
  };
  objects.forEach((o, i) => {
    const r = rec[i];
    add(THREE.VectorKeyframeTrack, `${o.name}.position`, r.p, 3, rest[i].p.toArray(), 0.00012);
    add(THREE.QuaternionKeyframeTrack, `${o.name}.quaternion`, r.q, 4, rest[i].q.toArray(), 0.0006);
    add(THREE.VectorKeyframeTrack, `${o.name}.scale`, r.s, 3, rest[i].s.toArray(), 0.001);
    if (r.m) add(THREE.NumberKeyframeTrack, `${o.name}.morphTargetInfluences`, r.m, rest[i].m.length, rest[i].m, 0.004);
  });
  return new THREE.AnimationClip(name, duration, tracks);
}

/** Writes a GLB from a scene and its clips; returns the size in bytes. */
export async function writeGlb(file, scene, animations) {
  scene.updateMatrixWorld(true);
  const buffer = await new GLTFExporter().parseAsync(scene, { binary: true, animations, onlyVisible: false });
  const out = path.resolve(ROOT, file);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, Buffer.from(buffer));
  return buffer.byteLength;
}

/** Repeatable pseudo-random numbers so rebuilds give identical files. */
export function random(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
