/* Builds public/props/OR_props.glb: equipment, gloved hands and their clips.
 *
 * Each piece sits under an "anchor_<place>" node. The app moves those anchors
 * onto whichever patient is loaded, so clips here are relative to the mouth,
 * neck, chest and so on, never to one patient. Hand clips are relative to the
 * anchor listed for them in src/components/patient/animation/sequences.ts.
 *
 *   node tools/animations/build-props.mjs
 */
import * as THREE from 'three';
import { RAD, V, bake, clamp01, ease, loadSkeleton, readGlb, writeGlb } from './lib.mjs';
import { Hand, mixPose } from './hands.mjs';
import * as E from './models.mjs';
import { computeAnchors, surfaceHeight } from '../../src/components/patient/animation/ptRig.ts';

const glb = readGlb('public/patient/PT_AM_0.glb');
const { bones } = loadSkeleton(glb);
const surfaces = glb.json.meshes.filter((m) => /body|head/.test(m.name)).map((m) => ({
  position: glb.accessor(m.primitives[0].attributes.POSITION),
  index: glb.accessor(m.primitives[0].indices),
}));
const anchors = computeAnchors(bones, surfaces);
/** Skin height near an anchor, relative to it. */
const skin = (name) => (x, z) => {
  const a = anchors[name].position;
  return surfaceHeight(surfaces, a.x + x, a.z + z, a.y - 0.05) - a.y;
};

// ─── Scene ──────────────────────────────────────────────────────────────────
const mask = E.faceMask(skin('mouth'));
const bag = E.resuscitator();
mask.add(bag);
const scope = E.laryngoscope();
const ett = E.trachealTube();
const [needle, cannula] = E.decompressionNeedle();
const [knife, bougie, cricTube, incision] = E.frontOfNeck();
const padR = E.defibPad('PadR', skin('padR'), { turn: -0.35 });
// The left pad wraps the side of the chest, so mould it looking in from the
// side, with the arms left out.
const tilt = 52 * RAD;
const padL = E.defibPad('PadL', (() => {
  const prim = glb.json.meshes.find((m) => /body/.test(m.name)).primitives[0];
  const joints = glb.accessor(prim.attributes.JOINTS_0);
  const weights = glb.accessor(prim.attributes.WEIGHTS_0);
  const arm = glb.json.skins[0].joints.map((i) => /^(upperarm|lowerarm|hand|wrist)/.test(glb.json.nodes[i].name));
  const onArm = (v) => [0, 1, 2, 3].reduce((w, k) => w + (arm[joints[v * 4 + k]] ? weights[v * 4 + k] : 0), 0) > 0.4;
  const source = glb.accessor(prim.attributes.POSITION);
  const all = glb.accessor(prim.indices);
  const index = [];
  for (let t = 0; t < all.length; t += 3) if (![0, 1, 2].some((k) => onArm(all[t + k]))) index.push(all[t], all[t + 1], all[t + 2]);
  const turn = (x, y) => [x * Math.cos(tilt) - y * Math.sin(tilt), x * Math.sin(tilt) + y * Math.cos(tilt)];
  const position = new Float32Array(source.length);
  for (let i = 0; i < source.length; i += 3) [position[i], position[i + 1], position[i + 2]] = [...turn(source[i], source[i + 1]), source[i + 2]];
  const a = anchors.padL.position;
  const [cx, cy] = turn(a.x, a.y);
  return (x, z) => surfaceHeight([{ position, index }], cx + x, a.z + z, cy - 0.03) - cy;
})(), { turn: 0.1, tilt });
const syringe = E.syringe();
const machine = E.anaesthesiaMachine();
machine.position.set(-0.92, 0, -1.02);
machine.rotation.y = 0.75;
const defib = E.defibrillator();
defib.position.set(-0.78, 0, 0.12);
defib.rotation.y = 1.15;
const stand = E.dripStand();
stand.position.set(0.62, 0, -1.12);
const pillow = E.pillow();
pillow.position.set(0, 0.817, -1.0);
pillow.scale.y = 0.03;

const at = {
  mouth: [mask, scope, ett],
  neck: [knife, bougie, cricTube, incision],
  sternum: [],
  needle: [needle, cannula],
  padR: [padR],
  padL: [padL],
  iv: [E.injectionPort(), syringe],
  room: [machine, defib, stand, pillow],
};
const scene = new THREE.Scene();
for (const [name, items] of Object.entries(at)) {
  const g = E.group(`anchor_${name}`, items);
  g.position.copy(anchors[name].position);
  scene.add(g);
}
const L = new Hand('l', glb, bones, E.M);
const R = new Hand('r', glb, bones, E.M);
scene.add(E.group('Hands', L.object, R.object));
scene.updateMatrixWorld(true);

// ─── Clip helpers ───────────────────────────────────────────────────────────
const clips = [];
const props = (name, duration, objects, pose) => clips.push(bake(name, duration, objects, pose));
/** Hands clip: every joint is stored so a pose never leaks in from another clip. */
const hands = (name, duration, which, pose) =>
  clips.push(bake(name, duration, which.flatMap((h) => h.objects), pose, { keepStill: true }));

const euler = (x, y = 0, z = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x * RAD, y * RAD, z * RAD, 'YXZ'));
/** Eased motion through [time, position, rotation] keys. */
const path = (...keys) => (t) => {
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const [a, b] = [keys[i], keys[i + 1]];
  const k = ease(t, a[0], b[0]);
  return { p: a[1].clone().lerp(b[1], k), q: (a[2] ?? euler(0)).clone().slerp(b[2] ?? euler(0), k) };
};
const apply = (o, { p, q }) => {
  o.position.copy(p);
  o.quaternion.copy(q);
};
/** A point or direction in a moving object's space, out to the anchor. */
const point = ({ p, q }, v) => v.clone().applyQuaternion(q).add(p);
const dir = ({ q }, v) => v.clone().applyQuaternion(q);

// Finger poses: degrees on top of the relaxed curl of the model.
const OPEN = { index: [-14, -12, -4], middle: [-14, -16, -6], ring: [-14, -20, -8], pinky: [-14, -22, -10], thumb: [-10, 0, 0, 0], spread: 6 };
const FIST = { index: [34, 58, 30], middle: [30, 52, 32], ring: [32, 50, 34], pinky: [32, 46, 32], thumb: [26, 26, 22, 34] };
const pinchFingers = { index: [16, 14, 8], middle: [22, 20, 10], ring: [30, 32, 16], pinky: [32, 34, 18] };

// ─── Mask: A1, A2, H1 ───────────────────────────────────────────────────────
const maskOn = path([0, V(0.05, 0.24, -0.1), euler(-24, 0, 8)], [0.8, V(0.004, 0.035, -0.006), euler(-7)], [1.2, V(0, 0, 0)]);
props('MaskOn', 1.2, [mask], (t) => apply(mask, maskOn(t)));
props('MaskOff', 0.9, [mask], (t) => apply(mask, maskOn(1.2 - (t / 0.9) * 1.2)));

// C-E grip: thumb and index press the mask down, the other three lift the jaw.
const CE = { index: [2, 22, 18], middle: [18, 14, 14], ring: [24, 18, 16], pinky: [26, 20, 18], thumb: [4, -26, 4, 16], spread: 12 };
const ceHand = (lift) => {
  L.place(V(0.064, 0.027, -0.034), V(-0.2, -0.42, 0.88), V(-0.86, -0.46, -0.08), { elbow: V(0.42, 0.42, -0.8), pose: CE });
  L.root.position.add(V(0.03, 0.05, -0.05).multiplyScalar(lift));
};
hands('HandMaskGrip', 1.2, [L], (t) => {
  const k = 1 - ease(t, 0.25, 1.2);
  ceHand(0);
  L.root.position.add(V(0.07, 0.24, -0.13).multiplyScalar(k));
});
hands('HandMaskRelease', 0.9, [L], (t) => {
  ceHand(0);
  L.root.position.add(V(0.1, 0.3, -0.22).multiplyScalar(ease(t)));
});

// ─── Bag: A3, H2 ────────────────────────────────────────────────────────────
// One squeeze: in over a third of the cycle, slow refill.
const squeeze = (u) => (u < 0.34 ? ease(u, 0, 0.34) : 1 - ease(u, 0.36, 0.8));
const bagBody = bag.getObjectByName('BagBody');
props('BagSqueeze', 1, [bagBody], (t) => { bagBody.morphTargetInfluences[0] = squeeze(t); });
const BAG_OPEN = { index: [-6, 6, 4], middle: [-8, 4, 4], ring: [-6, 6, 4], pinky: [-2, 8, 6], thumb: [-26, -16, 0, 4], spread: 8 };
const BAG_SHUT = { index: [16, 20, 12], middle: [14, 18, 12], ring: [14, 20, 12], pinky: [16, 22, 14], thumb: [-4, -4, 10, 14], spread: 4 };
const bagAxis = E.BAG.centre.clone().sub(E.BAG.neck).normalize();
const bagMid = E.BAG.neck.clone().addScaledVector(bagAxis, 0.118);
const bagHand = (k) => {
  const palm = V(0.2, -0.78, 0.6);
  palm.addScaledVector(bagAxis, -palm.dot(bagAxis)).normalize();
  // Fingers wrap across the bag; the thumb side points to the mask.
  const fingers = bagAxis.clone().cross(palm);
  R.place(bagMid.clone().addScaledVector(palm, -0.062 + 0.012 * k).addScaledVector(fingers, -0.016), fingers, palm, { elbow: V(-0.5, 0.45, -0.75), pose: mixPose(BAG_OPEN, BAG_SHUT, k) });
};
hands('HandBagSqueeze', 1, [R], (t) => bagHand(squeeze(t)));

// ─── Laryngoscopy: A5, A6, A7, H3 ───────────────────────────────────────────
const bladeIn = path(
  [0, V(-0.07, 0.24, -0.1), euler(28, 0, 0)],
  [0.45, V(-0.03, 0.15, -0.012), euler(100, 0, -10)],
  [0.95, V(-0.014, 0.07, -0.006), euler(98, 0, -8)],
  [1.4, V(0.003, 0.034, -0.004), euler(90, 0, 0)]);
const seated = bladeIn(1.4);
const lift = (k) => ({ p: seated.p.clone().add(V(0, 0.006, 0.014).multiplyScalar(k)), q: euler(90 - 3 * k) });
const bladeOut = (t) => {
  const out = path([0, lift(1).p, lift(1).q], [0.4, V(0.002, 0.13, -0.008), euler(96)], [1, V(0.07, 0.3, -0.12), euler(24)]);
  return out(t);
};
props('LaryngoscopeInsert', 1.4, [scope], (t) => apply(scope, bladeIn(t)));
props('LaryngoscopeLift', 0.7, [scope], (t) => apply(scope, lift(ease(t, 0, 0.7))));
props('LaryngoscopeRemove', 1, [scope], (t) => apply(scope, bladeOut(t)));
const scopeHand = (m) => {
  // Left fist round the handle, thumb toward its top.
  const h = dir(m, V(0, 1, 0));
  const palm = dir(m, V(-0.92, 0, 0.38));
  L.place(point(m, V(0, 0.082, 0)).addScaledVector(palm, -0.03).addScaledVector(h.clone().cross(palm), -0.004), h.clone().cross(palm), palm, { elbow: V(0.42, 0.55, -0.72), pose: FIST });
};
hands('HandLaryngoscope', 2.1, [L], (t) => scopeHand(t < 1.4 ? bladeIn(t) : lift(ease(t, 1.4, 2.1))));
hands('HandLaryngoscopeRemove', 1, [L], (t) => scopeHand(bladeOut(t)));

// ─── Tube: A8 to A11, H4, H5 ────────────────────────────────────────────────
/** out: 0 = in place, 1 = just clear of the mouth. The tube turns about its own arc. */
const tubeAt = (out, away = 0) => {
  const back = euler(out * 112);
  const c = E.ETT.centre;
  const p = c.clone().sub(c.clone().applyQuaternion(back));
  const roll = euler(0, -62 * ease(out));
  const pivot = V(E.ETT.x, 0, 0.0024);
  p.sub(pivot).applyQuaternion(roll).add(pivot).add(V(-0.1, 0.1, -0.05).multiplyScalar(away));
  return { p, q: roll.multiply(back) };
};
// The app clips tools a few centimetres inside the mouth, so the deep part can
// never show through a patient whose neck is bent more or less than this one's.
props('TubeInsert', 1.9, [ett], (t) => apply(ett, tubeAt(1 - ease(t, 0.45, 1.9), 1 - ease(t, 0, 0.55))));
props('TubeRemove', 1.3, [ett], (t) => apply(ett, tubeAt(ease(t, 0.1, 1), ease(t, 0.85, 1.3))));
const cuff = ett.getObjectByName('ETTCuff');
const pilot = ett.getObjectByName('ETTPilotBalloon');
props('CuffInflate', 0.8, [cuff, pilot], (t) => [cuff, pilot].forEach((o) => { o.morphTargetInfluences[0] = ease(t, 0, 0.8); }));
props('CuffDeflate', 0.6, [cuff, pilot], (t) => [cuff, pilot].forEach((o) => { o.morphTargetInfluences[0] = 1 - ease(t, 0, 0.6); }));

const PINCH = R.pinch(pinchFingers, 0.0125);
const tubeHand = (out, away = 0, release = 0) => {
  const m = tubeAt(out, away);
  const grip = point(m, V(E.ETT.x, 0.05, -0.005));
  R.place(grip, V(0.72, -0.62, 0.3).applyQuaternion(euler(0, -20 * out)), V(0.12, -0.5, -0.86), { elbow: V(-0.42, 0.72, -0.55), pose: mixPose(PINCH, { ...PINCH, index: [2, 4, 2], thumb: PINCH.thumb.map((x) => x * 0.5) }, release) });
  R.root.position.add(V(-0.14, 0.16, -0.12).multiplyScalar(release));
};
hands('HandTubePass', 2.6, [R], (t) => tubeHand(1 - ease(t, 0.45, 1.9), 1 - ease(t, 0, 0.55), ease(t, 2, 2.6)));
hands('HandExtubate', 1.8, [R], (t) => {
  const s = t - 0.5;
  tubeHand(ease(s, 0.1, 1), ease(s, 0.85, 1.3), 1 - ease(t, 0, 0.45));
});

// ─── CPR: H6 ────────────────────────────────────────────────────────────────
// One cycle; the app plays it at 110 a minute with the chest going down 5 cm.
const HEEL = { index: [-26, -24, -8], middle: [-26, -26, -10], ring: [-26, -28, -12], pinky: [-26, -28, -12], thumb: [-16, 6, 0, 0], spread: 5 };
const LACED = { index: [18, 32, 20], middle: [18, 32, 20], ring: [18, 32, 20], pinky: [18, 32, 20], thumb: [-8, 0, 6, 6], spread: 7 };
export const compression = (u) => (u < 0.45 ? ease(u, 0, 0.45) : 1 - ease(u, 0.45, 0.95));
hands('HandsCPR', 1, [L, R], (t) => {
  const y = -0.05 * compression(t);
  R.place(V(-0.012, 0.02 + y, 0.002), V(-0.98, 0.02, -0.18), V(0, -1, 0), { elbow: V(0.4, 0.9, 0.12), pose: HEEL });
  L.place(V(0.002, 0.052 + y, -0.002), V(-0.97, 0.03, 0.24), V(0, -1, 0), { elbow: V(0.4, 0.9, -0.14), pose: LACED });
});

// ─── Pads: R1 ───────────────────────────────────────────────────────────────
props('PadsOn', 1.4, [padR, padL], (t) => {
  apply(padR, path([0, V(-0.05, 0.22, -0.02), euler(12, 0, 18)], [0.7, V(0, 0, 0)])(Math.min(t, 0.7)));
  apply(padL, path([0, V(0.1, 0.26, 0), euler(8, 0, -20)], [0.65, V(0.1, 0.26, 0), euler(8, 0, -20)], [1.4, V(0, 0, 0)])(t));
});

// ─── Needle decompression: R3, H7 ───────────────────────────────────────────
const NEEDLE_PINCH = R.pinch({ index: [22, 26, 12], middle: [28, 30, 14], ring: [36, 40, 20], pinky: [38, 42, 22] }, 0.0095);
const depth = 0.046;
const needleIn = path([0, V(-0.06, 0.2, -0.03), euler(-18, 0, 16)], [0.8, V(0, 0.012, 0)], [1.05, V(0, 0.006, 0)], [1.7, V(0, -depth, 0)]);
const needleOut = path([2, V(0, -depth, 0)], [2.7, V(-0.01, 0.07, 0)], [3.2, V(-0.12, 0.24, -0.05), euler(-14, 0, 20)]);
const needleAt = (t) => (t < 2 ? needleIn(Math.min(t, 1.7)) : needleOut(t));
props('DecompressionNeedle', 3.2, [needle, cannula], (t) => {
  apply(needle, needleAt(t));
  apply(cannula, needleIn(Math.min(t, 1.7)));
});
hands('HandNeedle', 3.2, [R], (t) => {
  const m = needleAt(t);
  R.place(point(m, V(0, 0.098, 0)), V(0.55, -0.72, 0.42), V(0.62, 0.02, -0.78), { elbow: V(-0.62, 0.62, -0.48), pose: NEEDLE_PINCH });
});

// ─── Surgical airway: A12 to A14, H8 ────────────────────────────────────────
const KNIFE = R.pinch({ index: [20, 18, 8], middle: [30, 26, 12], ring: [38, 40, 20], pinky: [40, 44, 22] }, 0.007);
const knifeTilt = euler(-20, 0, 28);
const knifeAt = path(
  [0, V(-0.14, 0.2, -0.08), knifeTilt], [0.7, V(-0.009, 0.012, 0), knifeTilt], [1, V(-0.008, -0.006, 0), knifeTilt],
  [1.8, V(0.007, -0.006, 0), knifeTilt], [2.4, V(-0.14, 0.2, -0.08), knifeTilt]);
props('CricCut', 2.4, [knife, incision], (t) => {
  apply(knife, knifeAt(t));
  incision.scale.set(Math.max(0.01, ease(t, 1, 1.8)), 1, 1);
});
const bougieAt = path([0, V(-0.1, 0.24, -0.12), euler(-12, 0, 14)], [0.6, V(0, 0.07, -0.035), euler(-4)], [1.6, V(0, 0, 0)]);
props('CricBougie', 1.6, [bougie], (t) => apply(bougie, bougieAt(t)));
const cricAt = path([0, V(-0.06, 0.27, -0.13), euler(-14, 0, 6)], [0.7, V(0, 0.16, -0.075), euler(-8)], [1.7, V(0, 0, 0)]);
props('CricTube', 2.8, [cricTube, bougie], (t) => {
  apply(cricTube, cricAt(Math.min(t, 1.7)));
  bougie.position.copy(V(0, 0.32, -0.15).multiplyScalar(ease(t, 1.9, 2.8)));
});
// The left hand steadies the larynx throughout, thumb and finger on each side.
const LARYNX = L.pinch({ index: [22, 10, 6], middle: [26, 34, 18], ring: [30, 42, 22], pinky: [32, 44, 24] }, 0.042);
const steady = (k) => {
  L.place(V(0.014, 0.002, -0.022), V(-0.72, -0.66, 0.18), V(0.62, -0.75, -0.1), { elbow: V(0.85, 0.42, -0.3), pose: LARYNX });
  L.root.position.add(V(0.12, 0.2, -0.12).multiplyScalar(k));
};
const reach = V(0.6, -0.68, 0.4);
hands('HandsCricCut', 2.4, [L, R], (t) => {
  steady(1 - ease(t, 0, 0.6));
  R.place(point(knifeAt(t), V(0.0005, 0.052, 0)), reach, V(0.5, -0.1, -0.86), { elbow: V(-0.66, 0.6, -0.42), pose: KNIFE });
});
hands('HandsCricBougie', 1.6, [L, R], (t) => {
  steady(0);
  R.place(point(bougieAt(t), V(0, 0.15, -0.07)), reach, V(0.5, -0.1, -0.86), { elbow: V(-0.66, 0.6, -0.42), pose: KNIFE });
});
hands('HandsCricTube', 2.8, [L, R], (t) => {
  steady(ease(t, 2.2, 2.8));
  const m = cricAt(Math.min(t, 1.7));
  const onTube = point(m, V(0, 0.058, -0.012));
  const onBougie = V(0, 0.25, -0.115).add(V(0, 0.32, -0.15).multiplyScalar(ease(t, 1.95, 2.8)));
  R.place(onTube.lerp(onBougie, ease(t, 1.7, 1.95)), reach, V(0.5, -0.1, -0.86), { elbow: V(-0.66, 0.6, -0.42), pose: PINCH });
});

// ─── Drug: D1 ───────────────────────────────────────────────────────────────
// The syringe plugs into the port, the plunger travels, and it unplugs.
const fluid = syringe.getObjectByName('SyringeFluid');
const plunger = syringe.getObjectByName('SyringePlunger');
const dock = V(0.0115, 0, 0);
const syringeAt = path([0, V(0.13, 0.07, 0), euler(0, 0, 14)], [0.6, V(0.03, 0, 0)], [0.8, dock], [2.6, dock], [2.8, V(0.03, 0, 0)], [3.3, V(0.13, 0.07, 0), euler(0, 0, 14)]);
const push = (t) => clamp01((t - 0.95) / 1.5);
props('SyringePush', 3.3, [syringe, plunger, fluid], (t) => {
  apply(syringe, syringeAt(t));
  const k = push(t);
  plunger.position.x = -E.PLUNGER * k;
  // Fluid shortens toward the nozzle, which sits 13 mm along the barrel.
  fluid.scale.x = Math.max(0.02, 1 - k);
  fluid.position.x = 0.0132 * (1 - fluid.scale.x);
});

const bytes = await writeGlb('public/props/OR_props.glb', scene, clips);
clips.forEach((c) => console.log(`${c.name.padEnd(24)} ${c.duration.toFixed(2)} s  ${c.tracks.length} tracks`));
let triangles = 0;
scene.traverse((o) => { if (o.isMesh) triangles += (o.geometry.index ?? o.geometry.attributes.position).count / 3; });
console.log(`OR_props.glb ${(bytes / 1024).toFixed(0)} KB, ${clips.length} clips, ${Math.round(triangles)} triangles`);
