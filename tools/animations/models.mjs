/* Equipment models, built to real-world size in metres. */
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { V } from './lib.mjs';

const mat = (name, color, o = {}) => new THREE.MeshStandardMaterial({ name, color, roughness: 0.5, metalness: 0, ...o });
export const M = {
  glove: mat('Glove', '#3f78c9', { roughness: 0.55 }),
  gown: mat('GownSleeve', '#5f9ea6', { roughness: 0.9, side: THREE.DoubleSide }),
  steel: mat('Steel', '#c3c9ce', { roughness: 0.28, metalness: 0.85 }),
  darkSteel: mat('DarkSteel', '#565d63', { roughness: 0.4, metalness: 0.7 }),
  clear: mat('ClearPlastic', '#dcecf2', { roughness: 0.12, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false }),
  tube: mat('TubePlastic', '#dfe9ec', { roughness: 0.25, transparent: true, opacity: 0.82 }),
  cuff: mat('CuffPlastic', '#a9d3ea', { roughness: 0.25, transparent: true, opacity: 0.75 }),
  blue: mat('BluePlastic', '#2c7fc4'),
  seal: mat('MaskSeal', '#6fb7d6', { roughness: 0.6 }),
  bag: mat('BagSilicone', '#4f86b8', { roughness: 0.45 }),
  green: mat('BreathingBag', '#3d8f78', { roughness: 0.55 }),
  white: mat('WhitePlastic', '#eef2f4', { roughness: 0.45 }),
  grey: mat('GreyPlastic', '#8b969e', { roughness: 0.6 }),
  dark: mat('DarkPlastic', '#2b3238', { roughness: 0.6 }),
  screen: mat('Screen', '#061014', { roughness: 0.2, emissive: '#0b3a2c', emissiveIntensity: 0.8 }),
  trace: mat('ScreenTrace', '#38f28a', { emissive: '#38f28a', emissiveIntensity: 1 }),
  yellow: mat('YellowPlastic', '#f0b92b'),
  orange: mat('OrangePlastic', '#e8792b'),
  red: mat('RedPlastic', '#c9302c'),
  purple: mat('PurplePlastic', '#7a4fa3'),
  label: mat('SyringeLabel', '#ffe600', { roughness: 0.7 }),
  drug: mat('DrugFluid', '#f4f6f2', { roughness: 0.3 }),
  pad: mat('PadFoam', '#f2f4f5', { roughness: 0.8, side: THREE.DoubleSide }),
  gel: mat('PadMark', '#d8443c', { roughness: 0.8, side: THREE.DoubleSide }),
  cloth: mat('PillowCloth', '#dfe8ea', { roughness: 0.95 }),
  wound: mat('Incision', '#6d1512', { roughness: 0.6 }),
};

export const group = (name, ...children) => {
  const g = new THREE.Group();
  g.name = name;
  children.flat().forEach((c) => g.add(c));
  return g;
};
export const mesh = (geometry, material, name = material.name) => {
  const m = new THREE.Mesh(geometry, material);
  m.name = name;
  return m;
};
/** Merges geometries that share a material into one mesh. */
export const merged = (name, material, ...geometries) =>
  mesh(mergeGeometries(geometries.map((g) => (g.index ? g.toNonIndexed() : g)).map((g) => {
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k);
    return g;
  })), material, name);

export const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
/** Cylinder between two points. */
export const rod = (a, b, r1, r2 = r1, segments = 20) => {
  const d = b.clone().sub(a);
  return new THREE.CylinderGeometry(r2, r1, d.length(), segments)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize()))
    .translate(...a.clone().add(b).multiplyScalar(0.5).toArray());
};
/** Round tube along points; `radius` is a number or a function of 0..1. */
export function sweep(points, radius, { segments = 48, sides = 14, closed = true } = {}) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  const g = new THREE.TubeGeometry(curve, segments, 1, sides, false);
  const p = g.attributes.position;
  const v = V(0, 0, 0);
  for (let i = 0; i <= segments; i++) {
    const c = curve.getPointAt(i / segments);
    const edge = closed && (i === 0 || i === segments) ? 0.02 : 1;
    const r = (typeof radius === 'function' ? radius(i / segments) : radius) * edge;
    for (let j = 0; j <= sides; j++) {
      const k = i * (sides + 1) + j;
      v.fromBufferAttribute(p, k).sub(c).multiplyScalar(r).add(c);
      p.setXYZ(k, v.x, v.y, v.z);
    }
  }
  g.computeVertexNormals();
  return g;
}
/** Solid of revolution about +Y from [radius, height] pairs. */
export const lathe = (profile, segments = 28) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments);
/** Adds a shape key made by moving every vertex with `move`. */
export function morph(m, name, move) {
  const base = m.geometry.attributes.position;
  const out = new Float32Array(base.count * 3);
  const v = V(0, 0, 0);
  for (let i = 0; i < base.count; i++) {
    v.fromBufferAttribute(base, i);
    move(v.clone(), v).sub(new THREE.Vector3().fromBufferAttribute(base, i)).toArray(out, i * 3);
  }
  const attribute = new THREE.BufferAttribute(out, 3);
  attribute.name = name;
  m.geometry.morphAttributes.position = [attribute];
  m.geometry.morphTargetsRelative = true;
  m.updateMorphTargets();
  m.userData.targetNames = [name];
  return m;
}
const marker = (name, x, y, z) => {
  const o = new THREE.Object3D();
  o.name = name;
  o.position.set(x, y, z);
  return o;
};

/** Face mask shaped to the face; `faceHeight(x, z)` is relative to the mouth. */
export function faceMask(faceHeight) {
  const N = 40;
  const [rx, rz, cz] = [0.04, 0.056, -0.008];
  const ring = Array.from({ length: N + 1 }, (_, i) => {
    const a = (i / N) * Math.PI * 2;
    const taper = 1 - 0.22 * Math.max(0, -Math.sin(a)); // narrower over the nose
    const x = Math.cos(a) * rx * taper;
    const z = cz + Math.sin(a) * rz;
    return V(x, Math.max(-0.034, faceHeight(x, z)) + 0.007, z);
  });
  // Smooth the ring so the cushion does not follow every fold.
  for (let r = 0; r < 4; r++) for (let i = 0; i < N; i++) ring[i].y = (ring[(i + N - 1) % N].y + 2 * ring[i].y + ring[(i + 1) % N].y) / 4;
  ring[N].copy(ring[0]);
  const position = [];
  const index = [];
  const levels = [[1, 0], [0.99, 0.35], [0.88, 0.7], [0.62, 0.92], [0.28, 1]];
  const top = 0.05;
  levels.forEach(([s, h], j) => {
    for (let i = 0; i <= N; i++) {
      const p = ring[i];
      position.push(p.x * s, p.y + (top - p.y) * h, cz + (p.z - cz) * s);
      if (j && i < N) {
        const a = (j - 1) * (N + 1) + i, b = j * (N + 1) + i;
        index.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  });
  const dome = new THREE.BufferGeometry();
  dome.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  dome.setIndex(index);
  dome.computeVertexNormals();
  const cushion = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ring.slice(0, N), true), 80, 0.0075, 10, true);
  const port = lathe([[0.0125, 0.046], [0.0125, 0.075], [0.0105, 0.075], [0.0105, 0.05]]).translate(0, 0, cz);
  return group('Mask', mesh(dome, M.clear, 'MaskDome'), mesh(cushion, M.seal, 'MaskCushion'), mesh(port, M.blue, 'MaskCollar'), marker('MaskPort', 0, 0.075, cz));
}

/** Self-inflating bag, reaching toward the clinician's right hand. */
export const BAG = { from: V(0, 0.075, -0.008), neck: V(-0.05, 0.112, -0.03), centre: V(-0.165, 0.135, -0.075) };
export function resuscitator() {
  const axis = BAG.centre.clone().sub(BAG.neck).normalize();
  const at = (d) => BAG.neck.clone().addScaledVector(axis, d);
  const elbow = merged('BagElbow', M.clear.clone(), rod(BAG.from, V(0, 0.108, -0.014), 0.0135), sweep([V(0, 0.1, -0.012), V(-0.008, 0.112, -0.016), BAG.neck], 0.012, { segments: 10 }));
  elbow.material.name = 'ValvePlastic';
  elbow.material.opacity = 0.7;
  const body = mesh(mergeVertices(lathe([[0.001, 0], [0.014, 0.002], [0.016, 0.02], [0.035, 0.04], [0.052, 0.075], [0.056, 0.115], [0.052, 0.155], [0.035, 0.19], [0.018, 0.205], [0.001, 0.208]], 32)), M.bag, 'BagBody');
  body.quaternion.setFromUnitVectors(V(0, 1, 0), axis);
  body.position.copy(BAG.neck);
  // Squeeze: flattened between the fingers and thumb.
  morph(body, 'squeeze', (v) => {
    const k = Math.exp(-(((v.y - 0.115) / 0.055) ** 2));
    return V(v.x * (1 - 0.5 * k), v.y, v.z * (1 + 0.14 * k));
  });
  const reservoir = mesh(sweep([at(0.205), at(0.24), at(0.3), at(0.37)], (u) => 0.012 + 0.03 * Math.sin(Math.min(1, u * 1.15) * Math.PI) ** 0.7, { segments: 24 }), M.clear, 'BagReservoir');
  return group('Bag', elbow, body, reservoir);
}

// Tracheal tube in its final place, relative to the mouth: a 14 cm radius arc,
// entering at the right corner of the mouth, then straight down the trachea.
export const ETT = { x: -0.012, R: 0.14, centre: V(-0.012, 0.045, 0.135), top: V(-0.012, 0.075, -0.005), split: 52 };
const ettPoint = (deg) => {
  const a = (deg * Math.PI) / 180;
  return V(ETT.x, ETT.centre.y - ETT.R * Math.sin(a), ETT.centre.z - ETT.R * Math.cos(a));
};
export function trachealTube() {
  const upper = [V(ETT.x, 0.07, -0.005), ...[0, 10, 20, 30, 40, ETT.split].map(ettPoint)];
  const end = ettPoint(75);
  const down = V(0, -Math.cos((75 * Math.PI) / 180), Math.sin((75 * Math.PI) / 180));
  const lower = [ettPoint(ETT.split), ettPoint(60), ettPoint(68), end, end.clone().addScaledVector(down, 0.03), end.clone().addScaledVector(down, 0.07)];
  const cuffPath = [end.clone().addScaledVector(down, 0.008), end.clone().addScaledVector(down, 0.022), end.clone().addScaledVector(down, 0.036)];
  const cuff = mesh(sweep(cuffPath, 0.0057, { segments: 14 }), M.cuff, 'ETTCuff');
  const curve = new THREE.CatmullRomCurve3(cuffPath);
  morph(cuff, 'inflate', (v) => {
    let best = 0;
    for (let i = 0; i <= 28; i++) if (curve.getPointAt(i / 28).distanceTo(v) < curve.getPointAt(best).distanceTo(v)) best = i / 28;
    const c = curve.getPointAt(best);
    return v.sub(c).multiplyScalar(1 + 1.1 * Math.sin(best * Math.PI) ** 0.6).add(c);
  });
  const lines = [6, 14, 22, 30].map((d) => rod(ettPoint(d - 0.35), ettPoint(d + 0.35), 0.0054, 0.0054, 14));
  const connector = merged('ETTConnector', M.blue, rod(V(ETT.x, 0.064, -0.005), V(ETT.x, 0.072, -0.005), 0.0105), rod(V(ETT.x, 0.07, -0.005), V(ETT.x, 0.092, -0.005), 0.0078, 0.0074));
  const pilotLine = mesh(sweep([ettPoint(8), V(-0.03, 0.03, 0.002), V(-0.05, 0.012, 0.012), V(-0.058, 0.004, 0.02)], 0.001, { segments: 20, sides: 6 }), M.blue, 'ETTPilotLine');
  const at = V(-0.0615, 0.001, 0.0245);
  const balloon = mesh(new THREE.SphereGeometry(1, 18, 12).scale(0.0055, 0.0022, 0.0105).rotateY(-0.7).translate(...at.toArray()), M.cuff, 'ETTPilotBalloon');
  morph(balloon, 'inflate', (v) => V(at.x + (v.x - at.x) * 1.12, at.y + (v.y - at.y) * 2.7, at.z + (v.z - at.z) * 1.05));
  const tip = group('ETTLower', mesh(sweep(lower, 0.0052, { segments: 40 }), M.tube, 'ETTShaftLower'), cuff);
  return group('ETT', mesh(sweep(upper, 0.0052, { segments: 48 }), M.tube, 'ETTShaftUpper'), merged('ETTMarks', M.dark, ...lines), connector, pilotLine, balloon, tip, marker('ETTPort', ETT.x, 0.09, -0.005));
}

/** Macintosh blade: runs along +Z and curves toward the handle, which runs along +Y. */
export const BLADE_LENGTH = 0.118;
export function laryngoscope() {
  const S = 22;
  const section = [[-0.011, 0], [0.004, 0], [0.004, -0.011], [0.009, -0.0125], [0.009, -0.0137], [0.0028, -0.0122], [0.0028, -0.0013], [-0.011, -0.0013]];
  const position = [];
  const index = [];
  for (let i = 0; i <= S; i++) {
    const u = i / S;
    const z = u * BLADE_LENGTH;
    const y = 0.034 * u * u - 0.004 * u; // the curve
    const flange = 1 - 0.85 * Math.max(0, (u - 0.35) / 0.65);
    for (const [x, h] of section) position.push(x, y + h * (h < -0.002 ? flange : 1), z);
    if (i) for (let k = 0; k < section.length; k++) {
      const a = (i - 1) * section.length + k, b = (i - 1) * section.length + ((k + 1) % section.length);
      const c = i * section.length + k, d = i * section.length + ((k + 1) % section.length);
      index.push(a, b, c, b, d, c);
    }
  }
  const blade = new THREE.BufferGeometry();
  blade.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  blade.setIndex(index);
  const flat = blade.toNonIndexed();
  flat.computeVertexNormals();
  const steel = M.steel.clone();
  steel.name = 'BladeSteel';
  steel.side = THREE.DoubleSide;
  const handle = lathe([[0.001, 0.012], [0.0105, 0.012], [0.0135, 0.022], [0.0145, 0.03], [0.0145, 0.128], [0.0135, 0.136], [0.001, 0.138]], 24);
  const knurls = Array.from({ length: 9 }, (_, i) => lathe([[0.0142, 0.036 + i * 0.01], [0.0152, 0.038 + i * 0.01], [0.0142, 0.04 + i * 0.01]], 24));
  const bulb = new THREE.SphereGeometry(0.0022, 10, 8).translate(-0.004, 0.006, 0.066);
  return group('Laryngoscope',
    mesh(flat, steel, 'LaryngoscopeBlade'),
    merged('LaryngoscopeHook', M.steel, box(0.013, 0.02, 0.016, -0.003, 0.006, -0.004)),
    merged('LaryngoscopeHandle', M.darkSteel, handle, ...knurls),
    mesh(bulb, mat('LaryngoscopeLight', '#fff6d8', { emissive: '#fff2c4', emissiveIntensity: 2 })));
}

/** 20 mL syringe along +X, nozzle at the origin. */
export function syringe() {
  const alongX = (g) => g.rotateZ(-Math.PI / 2); // +Y profile → +X
  const barrel = alongX(lathe([[0.0022, 0], [0.0022, 0.008], [0.0098, 0.012], [0.0098, 0.092], [0.0165, 0.092], [0.0165, 0.0945], [0.0088, 0.0945], [0.0088, 0.013]], 28));
  const fluid = alongX(lathe([[0.001, 0.0132], [0.0085, 0.0135], [0.0085, 0.078], [0.001, 0.078]], 24));
  const label = alongX(new THREE.CylinderGeometry(0.0101, 0.0101, 0.042, 28, 1, true).translate(0, 0.05, 0));
  const plunger = group('SyringePlunger',
    merged('PlungerSeal', M.dark, alongX(lathe([[0.001, 0.0785], [0.0086, 0.0785], [0.0086, 0.085], [0.001, 0.085]], 24))),
    merged('PlungerRod', M.white, alongX(box(0.012, 0.075, 0.0022, 0, 0.12, 0)), alongX(box(0.0022, 0.075, 0.012, 0, 0.12, 0)), alongX(lathe([[0.001, 0.156], [0.0125, 0.156], [0.0125, 0.159], [0.001, 0.159]], 24))));
  const drug = group('SyringeFluid', mesh(fluid, M.drug, 'SyringeFluidBody'));
  const lm = M.label;
  lm.side = THREE.DoubleSide;
  return group('Syringe', mesh(barrel, M.clear, 'SyringeBarrel'), mesh(label, lm, 'SyringeLabel'), drug, plunger);
}
/** Travel of the plunger for a full push. */
export const PLUNGER = 0.063;

export function injectionPort() {
  const tap = merged('StopcockBody', M.white, rod(V(0, 0, -0.018), V(0, 0, 0.018), 0.0045), rod(V(0, 0, 0), V(0.012, 0, 0), 0.0042, 0.0034), new THREE.SphereGeometry(0.0062, 14, 10));
  return group('InjectionPort', tap, merged('StopcockTap', M.blue, box(0.006, 0.004, 0.026, 0, 0.007, 0.004)), marker('IVPortUp', 0, 0, -0.018), marker('IVPortDown', 0, 0, 0.018));
}

/** 14 G cannula over needle, pointing down (-Y), tip at the origin. */
export function decompressionNeedle() {
  const needle = group('Needle',
    mesh(rod(V(0, 0, 0), V(0, 0.085, 0), 0.0004, 0.0009, 12), M.steel, 'NeedleShaft'),
    merged('NeedleHub', M.clear, rod(V(0, 0.078, 0), V(0, 0.112, 0), 0.0042, 0.0046)),
    merged('NeedleCap', M.white, rod(V(0, 0.11, 0), V(0, 0.118, 0), 0.0052)));
  const cannula = group('Cannula',
    merged('CannulaSheath', M.white, rod(V(0, 0.005, 0), V(0, 0.062, 0), 0.0011, 0.0014, 12)),
    merged('CannulaHub', M.orange, rod(V(0, 0.06, 0), V(0, 0.077, 0), 0.0034, 0.0046), box(0.024, 0.0016, 0.009, 0, 0.066, 0)));
  return [needle, cannula];
}

/** Scalpel with its tip at the origin and the handle rising along +Y. */
export function scalpel() {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(0.0075, 0.01, 0.0065, 0.034);
  shape.lineTo(0, 0.034);
  shape.closePath();
  const blade = new THREE.ExtrudeGeometry(shape, { depth: 0.0006, bevelEnabled: false }).translate(-0.003, 0, -0.0003);
  return group('Scalpel', mesh(blade, M.steel, 'ScalpelBlade'), merged('ScalpelHandle', M.green, box(0.008, 0.115, 0.0035, 0.0005, 0.09, 0)));
}

/** Bougie, tube and incision for the surgical airway, relative to the neck. +Z is toward the chest. */
export function frontOfNeck() {
  const path = [V(0, 0.34, -0.15), V(0, 0.25, -0.115), V(0, 0.15, -0.07), V(0, 0.07, -0.032), V(0, 0.02, -0.008), V(0, -0.006, 0.006), V(0, -0.02, 0.03), V(0, -0.026, 0.07), V(0, -0.028, 0.11)];
  const bougie = group('Bougie', mesh(sweep(path, 0.0025, { segments: 60, sides: 10 }), M.yellow, 'BougieShaft'));
  const shaft = [V(0, 0.06, -0.012), V(0, 0.03, -0.009), V(0, 0.008, -0.002), V(0, -0.012, 0.014), V(0, -0.024, 0.045), V(0, -0.027, 0.085)];
  const tube = group('CricTube',
    mesh(sweep(shaft, 0.0046, { segments: 40 }), M.tube, 'CricTubeShaft'),
    merged('CricTubeFlange', M.white, box(0.05, 0.0022, 0.016, 0, 0.007, -0.002)),
    merged('CricTubeConnector', M.blue, rod(V(0, 0.056, -0.0118), V(0, 0.064, -0.0125), 0.0105), rod(V(0, 0.062, -0.0123), V(0, 0.082, -0.014), 0.0078)),
    marker('CricPort', 0, 0.082, -0.014));
  const cut = mesh(new THREE.SphereGeometry(1, 16, 8).scale(0.009, 0.0011, 0.0016), M.wound, 'Incision');
  cut.position.y = 0.0005;
  return [scalpel(), bougie, tube, cut];
}

/** Defibrillator pad moulded to the chest. `height(x, z)` is relative to the pad's anchor. */
export function defibPad(name, height, { w = 0.085, h = 0.115, turn = 0, tilt = 0 } = {}) {
  const N = 14;
  const plane = (s, lift, material, part) => {
    const position = [];
    const index = [];
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      // Rounded rectangle from a square grid.
      let a = (i / N) * 2 - 1, b = (j / N) * 2 - 1;
      const corner = Math.max(0, Math.abs(a) - 0.7) + Math.max(0, Math.abs(b) - 0.7) > 0.3 ? 0.93 : 1;
      a *= (w / 2) * s * corner;
      b *= (h / 2) * s * corner;
      const x = a * Math.cos(turn) - b * Math.sin(turn);
      const z = a * Math.sin(turn) + b * Math.cos(turn);
      position.push(x, height(x, z) + lift, z);
      if (i < N && j < N) {
        const k = j * (N + 1) + i;
        index.push(k, k + N + 1, k + 1, k + 1, k + N + 1, k + N + 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    return mesh(g, material, part);
  };
  const y = height(0, 0);
  const pad = group(`${name}Shape`, plane(1, 0.005, M.pad, `${name}Foam`), plane(0.5, 0.0065, M.gel, `${name}Mark`), merged(`${name}Snap`, M.dark, rod(V(0, y + 0.004, 0), V(0, y + 0.01, 0), 0.006)), marker(`${name}Lead`, 0, y + 0.01, 0));
  pad.rotation.z = -tilt;
  return group(name, pad);
}

export function anaesthesiaMachine() {
  const g = group('AnaesthesiaMachine',
    merged('MachineBody', M.white, box(0.56, 0.62, 0.46, 0, 0.45, 0), box(0.6, 0.03, 0.52, 0, 0.785, 0.01), box(0.56, 0.5, 0.05, 0, 1.05, -0.2), box(0.6, 0.03, 0.3, 0, 1.31, -0.09)),
    merged('MachineDrawers', M.grey, ...[0.27, 0.45, 0.63].map((y) => box(0.5, 0.15, 0.012, 0, y, 0.234)), box(0.5, 0.05, 0.42, 0, 0.115, 0)),
    merged('MachineTrim', M.dark, ...[0.3, 0.48, 0.66].map((y) => box(0.18, 0.014, 0.02, 0, y, 0.246)), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => new THREE.CylinderGeometry(0.05, 0.05, 0.03, 18).rotateZ(Math.PI / 2).translate(x * 0.24, 0.05, z * 0.2)), box(0.46, 0.3, 0.05, 0.02, 1.5, -0.06), box(0.05, 0.08, 0.05, 0.02, 1.35, -0.09)),
    mesh(box(0.42, 0.26, 0.004, 0.02, 1.5, -0.032), M.screen, 'MachineScreen'),
    merged('MachineTraces', M.trace, ...[0, 1, 2].flatMap((r) => Array.from({ length: 24 }, (_, i) => {
      const wave = (k) => [0, 0.1, 0, -0.25, 1, -0.3, 0, 0.2, 0.25, 0, 0, 0][k % 12] * [0.03, 0.022, 0.026][r];
      const x = (k) => -0.16 + k * 0.0125;
      return rod(V(x(i), 1.57 - r * 0.075 + wave(i), -0.028), V(x(i + 1), 1.57 - r * 0.075 + wave(i + 1), -0.028), 0.0014, 0.0014, 5);
    }))),
    merged('VaporizerSevo', M.yellow, box(0.09, 0.15, 0.09, 0.07, 1.06, -0.12)),
    merged('VaporizerIso', M.purple, box(0.09, 0.15, 0.09, 0.185, 1.06, -0.12)),
    merged('VaporizerDials', M.dark, ...[0.07, 0.185].map((x) => new THREE.CylinderGeometry(0.036, 0.036, 0.03, 20).translate(x, 1.15, -0.12))));
  // Ascending bellows: full at rest, pushed down as the ventilator breathes in.
  const folds = [[0.001, 0]];
  for (let i = 0; i < 9; i++) folds.push([0.05, 0.006 + i * 0.019], [0.062, 0.0155 + i * 0.019]);
  folds.push([0.055, 0.177], [0.001, 0.18]);
  const bellows = mesh(lathe(folds, 28), M.dark, 'Bellows');
  bellows.position.set(-0.16, 0.835, 0.02);
  g.add(merged('BellowsBase', M.grey, new THREE.CylinderGeometry(0.085, 0.09, 0.035, 28).translate(-0.16, 0.817, 0.02)), bellows,
    mesh(lathe([[0.078, 0.835], [0.078, 1.03], [0.06, 1.055], [0.001, 1.06]], 32).translate(-0.16, 0, 0.02), M.clear, 'BellowsDome'),
    merged('AbsorberCan', M.clear, new THREE.CylinderGeometry(0.06, 0.06, 0.16, 24).translate(0.13, 0.72, 0.3)),
    merged('AbsorberLime', M.white, new THREE.CylinderGeometry(0.055, 0.055, 0.11, 24).translate(0.13, 0.7, 0.3)),
    merged('MachinePorts', M.blue, rod(V(0.06, 0.82, 0.27), V(0.06, 0.82, 0.32), 0.013), rod(V(0.2, 0.82, 0.27), V(0.2, 0.82, 0.32), 0.013), box(0.2, 0.05, 0.1, 0.13, 0.82, 0.24)),
    marker('CircuitOut', 0.06, 0.82, 0.32), marker('CircuitBack', 0.2, 0.82, 0.32));
  return g;
}

export function defibrillator() {
  return group('Defibrillator',
    merged('DefibCart', M.grey, box(0.42, 0.03, 0.34, 0, 0.8, 0), box(0.42, 0.03, 0.34, 0, 0.35, 0), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => rod(V(x * 0.19, 0.03, z * 0.15), V(x * 0.19, 0.8, z * 0.15), 0.011))),
    merged('DefibBody', M.white, box(0.32, 0.24, 0.17, 0, 0.935, 0), box(0.32, 0.03, 0.03, 0, 1.085, 0), box(0.03, 0.05, 0.03, -0.145, 1.06, 0), box(0.03, 0.05, 0.03, 0.145, 1.06, 0)),
    mesh(box(0.18, 0.12, 0.004, -0.05, 0.965, 0.087), M.screen, 'DefibScreen'),
    merged('DefibTrace', M.trace, ...Array.from({ length: 16 }, (_, i) => rod(V(-0.13 + i * 0.01, 0.965 + 0.022 * Math.sin(i * 1.7) * Math.cos(i * 0.6), 0.091), V(-0.12 + i * 0.01, 0.965 + 0.022 * Math.sin((i + 1) * 1.7) * Math.cos((i + 1) * 0.6), 0.091), 0.0013, 0.0013, 5))),
    merged('DefibDial', M.dark, new THREE.CylinderGeometry(0.022, 0.022, 0.016, 20).rotateX(Math.PI / 2).translate(0.1, 0.985, 0.09)),
    mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.012, 20).rotateX(Math.PI / 2).translate(0.1, 0.92, 0.09), mat('DefibShockButton', '#d8562c', { emissive: '#ff4d1a', emissiveIntensity: 0 }), 'DefibShockButton'),
    marker('DefibLead', -0.16, 0.9, 0));
}

export function dripStand() {
  return group('DripStand',
    merged('StandPole', M.steel, rod(V(0, 0.04, 0), V(0, 1.95, 0), 0.011), ...[0, 1, 2, 3, 4].map((i) => rod(V(0, 0.07, 0), V(0.26 * Math.cos(i * 1.257), 0.04, 0.26 * Math.sin(i * 1.257)), 0.01)), rod(V(-0.09, 1.95, 0), V(0.09, 1.95, 0), 0.005)),
    mesh(new THREE.SphereGeometry(1, 22, 14).scale(0.062, 0.125, 0.02).translate(-0.085, 1.79, 0), M.clear, 'FluidBag'),
    mesh(new THREE.SphereGeometry(1, 22, 14).scale(0.056, 0.088, 0.016).translate(-0.085, 1.765, 0), mat('BagFluid', '#cfe6ee', { transparent: true, opacity: 0.6, depthWrite: false }), 'FluidBagLiquid'),
    merged('FluidBagLabel', M.blue, box(0.06, 0.05, 0.003, -0.085, 1.8, 0.0205)),
    merged('DripChamber', M.clear, rod(V(-0.085, 1.6, 0), V(-0.085, 1.66, 0), 0.009)),
    marker('DripLine', -0.085, 1.6, 0));
}

/** Pillow with its base at the origin; the app scales its height. */
export const pillow = () => {
  const g = new THREE.BoxGeometry(0.34, 1, 0.24, 24, 6, 18);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i) / 0.17, p.getY(i) * 2, p.getZ(i) / 0.12];
    const puff = Math.sqrt(Math.max(0, 1 - Math.abs(x) ** 4)) * Math.sqrt(Math.max(0, 1 - Math.abs(z) ** 4));
    const dent = 0.35 * Math.exp(-((x / 0.42) ** 2) - (z / 0.8) ** 2);
    p.setY(i, 0.5 + 0.5 * y * (0.15 + 0.85 * puff) - (y > 0 ? dent * puff * 0.7 : 0));
  }
  g.computeVertexNormals();
  return group('Pillow', mesh(g, M.cloth, 'PillowBody'));
};
