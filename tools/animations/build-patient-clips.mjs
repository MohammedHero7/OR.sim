/* Builds public/patient/animations/PT_clips.glb
 *
 * Every patient clip, on the PT skeleton, with no patient mesh inside. The app
 * plays each clip as a change from the rest pose, so any patient whose bones
 * have the PT names can use all of them.
 *
 *   node tools/animations/build-patient-clips.mjs
 */
import * as THREE from 'three';
import { RAD, V, bake, clamp01, ease, loadSkeleton, random, readGlb, rotateWorld, writeGlb } from './lib.mjs';

const glb = readGlb('public/patient/PT_AM_0.glb');
const { scene, bones: B, joints } = loadSkeleton(glb);
const X = V(1, 0, 0);
const Y = V(0, 1, 0);
const Z = V(0, 0, 1);
const SIDES = [['l', 1], ['r', -1]];
const FINGERS = ['index', 'middle', 'ring', 'pinky'];
const clips = [];

// The patient lies face up: +Y is up, -Z is toward the head, +X is their left.
// Negative turns about X tip the head back; positive turns flex it forward.

/** Bends one finger; degrees are added to the rest curl. */
const curl = (finger, side, knuckle, middle = knuckle, tip = middle * 0.6) => {
  [knuckle, middle, tip].forEach((deg, i) => {
    const bone = B[`${finger}_0${i + 1}_${side}`];
    if (bone) bone.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(Z, -deg * RAD));
  });
};

function clip(name, duration, names, pose) {
  const objects = [...new Set(names)].map((n) => {
    if (!B[n]) throw new Error(`${name}: no bone called ${n}`);
    return B[n];
  });
  clips.push(bake(name, duration, objects, pose));
}

// ─── Clips that already ship inside PT_AM_0 ─────────────────────────────────
// Kept to the face only: head movement is its own clip here, so mouth and head
// can be combined freely.
function existing(name) {
  const a = glb.json.animations.find((x) => x.name === name);
  const parts = a.channels
    .map((c) => ({ bone: glb.json.nodes[c.target.node].name, path: c.target.path, sampler: a.samplers[c.sampler] }))
    .filter((c) => c.bone.startsWith('FACIAL_') && c.path !== 'scale')
    .map((c) => {
      const Interpolant = c.path === 'rotation' ? THREE.QuaternionLinearInterpolant : THREE.LinearInterpolant;
      const n = c.path === 'rotation' ? 4 : 3;
      return { ...c, at: new Interpolant(glb.accessor(c.sampler.input), glb.accessor(c.sampler.output), n) };
    });
  const names = [...new Set(parts.map((p) => p.bone))];
  const duration = Math.max(...parts.map((p) => glb.accessor(p.sampler.input).at(-1)));
  return {
    names,
    duration,
    apply: (t) => parts.forEach((p) => {
      const v = p.at.evaluate(t);
      if (p.path === 'rotation') B[p.bone].quaternion.fromArray(v).normalize();
      else B[p.bone].position.fromArray(v);
    }),
  };
}

const eyes = existing('EyeClosing');
clip('EyesClosed', eyes.duration, eyes.names, eyes.apply);

const mouth = existing('MouthOpenHeadUp');
clip('MouthOpen', mouth.duration, mouth.names, mouth.apply);

// F1 Blink: lids close in 0.1 s and open more slowly.
clip('Blink', 0.4, eyes.names, (t) => {
  eyes.apply(eyes.duration * (t < 0.1 ? ease(t, 0, 0.1) : 1 - ease(t, 0.14, 0.4)));
});

// ─── Arms ───────────────────────────────────────────────────────────────────
// The model's arms hover above the table. ArmsRest lays them down and stays on.
const ARM = SIDES.flatMap(([s]) => [`upperarm_${s}`, `lowerarm_${s}`, `hand_${s}`]);
const restArms = (k) => SIDES.forEach(([s]) => {
  rotateWorld(B[`upperarm_${s}`], X, 2 * k);
  rotateWorld(B[`lowerarm_${s}`], X, 18 * k);
  rotateWorld(B[`hand_${s}`], X, -9 * k);
});
clip('ArmsRest', 1, ARM, (t) => restArms(ease(t)));

// M2 GoLimp: the head rolls to one side, hands roll open and fingers uncurl.
clip('GoLimp', 1.8, [
  'neck_01', 'neck_02', 'head', ...ARM, 'thigh_l', 'thigh_r',
  ...SIDES.flatMap(([s]) => FINGERS.flatMap((f) => [1, 2, 3].map((i) => `${f}_0${i}_${s}`))),
], (t) => {
  const roll = ease(t, 0, 1.1) + 0.12 * Math.sin(clamp01((t - 1) / 0.8) * Math.PI);
  rotateWorld(B.neck_01, Z, -4 * roll);
  rotateWorld(B.neck_02, Z, -5 * roll);
  rotateWorld(B.head, Z, -9 * roll);
  SIDES.forEach(([s, m], i) => {
    const k = ease(t, 0.1 + i * 0.12, 1.2 + i * 0.12);
    const settle = k + 0.1 * Math.sin(clamp01((t - 1.1) / 0.6) * Math.PI);
    rotateWorld(B[`upperarm_${s}`], Y, 4 * m * settle);
    rotateWorld(B[`lowerarm_${s}`], Z, -26 * m * settle);
    rotateWorld(B[`hand_${s}`], Z, -14 * m * settle);
    FINGERS.forEach((f, n) => curl(f, s, (-10 - n * 2) * k, (-8 - n * 3) * k));
    rotateWorld(B[`thigh_${s}`], Z, -7 * m * k);
  });
});

// ─── Head and airway ────────────────────────────────────────────────────────
// F9 HeadTilt: head back, chin up, for mask ventilation.
clip('HeadTilt', 1, ['neck_01', 'neck_02', 'head'], (t) => {
  const k = ease(t);
  rotateWorld(B.neck_01, X, 2 * k);
  rotateWorld(B.neck_02, X, -6 * k);
  rotateWorld(B.head, X, -14 * k);
});

// P1 SniffingPosition: lower neck flexes forward, head extends on the pillow.
clip('SniffingPosition', 1.2, ['neck_01', 'neck_02', 'head'], (t) => {
  const k = ease(t);
  rotateWorld(B.neck_01, X, 22 * k);
  rotateWorld(B.neck_02, X, -6 * k);
  rotateWorld(B.head, X, -34 * k);
});

// F10 TongueSweep: the blade pushes the tongue to the patient's left and down.
const TONGUE = ['FACIAL_C_Tongue1', 'FACIAL_C_Tongue2', 'FACIAL_C_Tongue3', 'FACIAL_C_Tongue4'];
clip('TongueSweep', 0.8, TONGUE, (t) => {
  const k = ease(t);
  const moveWorld = (bone, d) => {
    bone.parent.updateWorldMatrix(true, false);
    const q = bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
    bone.position.add(d.applyQuaternion(q));
  };
  moveWorld(B.FACIAL_C_Tongue1, V(0.005, -0.001, 0.006).multiplyScalar(k));
  moveWorld(B.FACIAL_C_Tongue2, V(0.004, 0, 0.002).multiplyScalar(k));
  TONGUE.slice(1).forEach((n) => rotateWorld(B[n], Y, 9 * k));
});

// ─── Muscles ────────────────────────────────────────────────────────────────
/** Brief random twitches: each bone fires at its own moments, then relaxes. */
function twitches(seed, duration, perBone, width) {
  const next = random(seed);
  const events = Array.from({ length: perBone }, (_, i) => ({
    at: ((i + next() * 0.8) / perBone) * duration,
    size: 0.4 + next() * 0.6,
    axis: V(next() - 0.5, next() - 0.5, next() - 0.5).normalize(),
  }));
  return (t) => events.reduce((sum, e) => {
    // Wrap so the loop has no seam.
    const d = Math.abs(((t - e.at + duration * 1.5) % duration) - duration / 2);
    const k = d < width ? Math.cos((d / width) * (Math.PI / 2)) ** 2 : 0;
    return sum.addScaledVector(e.axis, k * e.size);
  }, V(0, 0, 0));
}

function twitchLoop(name, duration, parts) {
  const all = parts.flatMap(({ bones, degrees = 0, shift = 0, perBone = 7, width = 0.07 }, p) =>
    bones.map((n, i) => ({ n, degrees, shift, f: twitches(p * 1000 + i * 17 + 3, duration, perBone, width) })));
  clip(name, duration, all.map((a) => a.n), (t) => all.forEach(({ n, degrees, shift, f }) => {
    const v = f(t);
    const size = v.length();
    if (size < 1e-4) return;
    if (degrees) rotateWorld(B[n], v, degrees * size);
    if (shift) B[n].position.addScaledVector(v, shift);
  }));
}

// M1 FasciculationWave, in three loops so the app can spread it from the face
// and hands to the trunk and legs.
const FACE = ['EyelidLowerA', 'CheekInner', 'CheekOuter', 'CheekLower', 'LipCorner', 'NasolabialBulge', 'Masseter', 'ForeheadIn', 'ForeheadOut', 'Temple']
  .flatMap((n) => [`FACIAL_L_${n}`, `FACIAL_R_${n}`]).filter((n) => B[n]);
twitchLoop('FasciculationFace', 3, [
  { bones: FACE, shift: 0.0022, perBone: 9 },
  { bones: ['FACIAL_C_Jaw'], degrees: 1, perBone: 6 },
]);
twitchLoop('FasciculationArms', 3, [
  { bones: SIDES.flatMap(([s]) => [`hand_${s}`, `lowerarm_${s}`]), degrees: 2 },
  { bones: SIDES.flatMap(([s]) => [...FINGERS, 'thumb'].flatMap((f) => [`${f}_01_${s}`, `${f}_02_${s}`])), degrees: 9, perBone: 9 },
]);
twitchLoop('FasciculationTrunkLegs', 3, [
  { bones: ['clavicle_l', 'clavicle_r', 'upperarm_l', 'upperarm_r'], degrees: 1.2 },
  { bones: ['clavicle_pec_l', 'clavicle_pec_r', 'spine_04_latissimus_l', 'spine_04_latissimus_r'], shift: 0.004, perBone: 9 },
  { bones: SIDES.flatMap(([s]) => [`thigh_fwd_${s}`, `thigh_out_${s}`, `thigh_in_${s}`, `thigh_fwd_lwr_${s}`]), shift: 0.005, perBone: 9 },
  { bones: SIDES.flatMap(([s]) => [`foot_${s}`, `ball_${s}`]), degrees: 3.5, perBone: 8 },
]);

const LIMBS = [
  'spine_02', 'spine_03', 'spine_04', 'spine_05', 'neck_01', 'head', 'clavicle_l', 'clavicle_r', ...ARM,
  'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r',
  ...SIDES.flatMap(([s]) => FINGERS.flatMap((f) => [1, 2, 3].map((i) => `${f}_0${i}_${s}`))),
];

// M4 ShockJolt: one hard whole-body contraction, over in under a second.
clip('ShockJolt', 0.9, LIMBS, (t) => {
  const k = t < 0.07 ? ease(t, 0, 0.07) : (1 - ease(t, 0.1, 0.6)) * (1 - 0.35 * Math.sin(clamp01((t - 0.35) / 0.55) * Math.PI));
  // Shoulders and hips stay on the table while the chest arches.
  rotateWorld(B.spine_02, X, -3 * k);
  rotateWorld(B.spine_03, X, -3 * k);
  rotateWorld(B.spine_04, X, 5 * k);
  rotateWorld(B.spine_05, X, 5 * k);
  rotateWorld(B.head, X, -7 * k);
  SIDES.forEach(([s, m]) => {
    rotateWorld(B[`clavicle_${s}`], Y, 5 * m * k);
    rotateWorld(B[`upperarm_${s}`], X, -13 * k);
    rotateWorld(B[`upperarm_${s}`], Y, 7 * m * k);
    rotateWorld(B[`lowerarm_${s}`], X, -20 * k);
    FINGERS.forEach((f) => curl(f, s, 18 * k, 26 * k));
    rotateWorld(B[`thigh_${s}`], X, -4 * k);
    rotateWorld(B[`foot_${s}`], X, 12 * k);
  });
});

// M5 SeizureTonic: the whole body stiffens and holds.
const tonic = (k) => {
  rotateWorld(B.spine_03, X, -2.5 * k);
  rotateWorld(B.spine_05, X, 2.5 * k);
  rotateWorld(B.head, X, -11 * k);
  SIDES.forEach(([s, m]) => {
    rotateWorld(B[`upperarm_${s}`], Y, 5 * m * k);
    rotateWorld(B[`lowerarm_${s}`], X, -42 * k);
    rotateWorld(B[`hand_${s}`], X, 28 * k);
    FINGERS.forEach((f) => curl(f, s, 30 * k, 40 * k));
    rotateWorld(B[`foot_${s}`], X, 24 * k);
  });
};
clip('SeizureTonic', 1.5, LIMBS, (t) => tonic(ease(t, 0, 0.9) + 0.03 * Math.sin(t * 70) * ease(t, 0.3, 1)));

// M6 SeizureClonic: rhythmic jerks added on top of the stiff pose; the app
// slows this loop down as the seizure goes on.
clip('SeizureClonic', 0.4, LIMBS, (t) => {
  const p = t / 0.4;
  const k = p < 0.25 ? ease(p, 0, 0.25) : 1 - ease(p, 0.25, 1);
  rotateWorld(B.spine_04, X, 1.5 * k);
  rotateWorld(B.head, X, 7 * k);
  SIDES.forEach(([s, m], i) => {
    const a = k * (i ? 0.85 : 1);
    rotateWorld(B[`upperarm_${s}`], X, -5 * a);
    rotateWorld(B[`upperarm_${s}`], Y, 4 * m * a);
    rotateWorld(B[`lowerarm_${s}`], X, -15 * a);
    rotateWorld(B[`thigh_${s}`], X, -3 * a);
    rotateWorld(B[`calf_${s}`], X, 5 * a);
    rotateWorld(B[`foot_${s}`], X, -10 * a);
  });
});

// ─── Output ─────────────────────────────────────────────────────────────────
// Blender only builds an armature for bones that a skinned mesh uses, so the
// file carries one tiny hidden triangle. The app ignores it.
scene.children.filter((o) => !o.children.length || !o.name.includes('rig')).forEach((o) => o.removeFromParent());
const rig = scene.children[0];
rig.name = 'PT_rig';
rig.children.filter((o) => !o.isBone).forEach((o) => o.removeFromParent());
const triangle = new THREE.BufferGeometry();
triangle.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.001, 0, 0, 0, 0.001, 0], 3));
triangle.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(12), 4));
triangle.setAttribute('skinWeight', new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4));
const holder = new THREE.SkinnedMesh(triangle, new THREE.MeshStandardMaterial({ name: 'Unused' }));
holder.name = 'PT_clips_holder';
rig.add(holder);
scene.updateMatrixWorld(true);
holder.bind(new THREE.Skeleton(joints), new THREE.Matrix4());

const bytes = await writeGlb('public/patient/animations/PT_clips.glb', rig, clips);
clips.forEach((c) => console.log(`${c.name.padEnd(24)} ${c.duration.toFixed(2)} s  ${c.tracks.length} tracks`));
console.log(`PT_clips.glb ${(bytes / 1024).toFixed(0)} KB, ${clips.length} clips`);
