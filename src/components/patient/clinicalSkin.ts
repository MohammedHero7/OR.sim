/* Clinical skin — region-aware skin signs for any rigged humanoid GLB.
 *
 *   cyanosis (central: lips, tongue, gums · peripheral: fingertips, nail beds,
 *   toes, ears, nose), pallor, flushing (face / neck / upper chest), jaundice
 *   (skin + sclera), mottling (knees and legs first, a lacy reticular pattern)
 *   and diaphoresis (wet sheen).
 *
 * How it works
 *   1. Region masks are built once, on the CPU, from each skinned mesh's bone
 *      weights: a vertex driven by a "lip" bone belongs to the lips, one driven
 *      by a distal finger bone to the fingertips, and so on. Bone names from
 *      MakeHuman (oris*, finger2-3.L, toe1-1.L…), MetaHuman (FACIAL_*Lip*,
 *      index_03_l, FACIAL_L_Ear…), Mixamo and Rigify are understood, so a new
 *      patient model needs no painting and no special export. Rigs without
 *      lip bones can ship a painted `_CLINICAL_MASK` vertex attribute instead.
 *   2. Skin, mucosa (tongue / gums) and eye materials get a small shader patch
 *      (onBeforeCompile) that recolours the texture inside those regions.
 *      Teeth stay white (only reddish texels count as gum), eye tint is
 *      limited to the bright sclera, so iris and teeth are left alone.
 *   3. Every sign eases toward its target with its own time constant, so
 *      cyanosis creeps in over seconds and jaundice over a minute, instead of
 *      snapping on each physiology tick.
 *
 * Framework-free (plain three.js). React Three Fiber users: see
 * useClinicalSkin.ts.
 */

import {
  Box3,
  BufferAttribute,
  Color,
  Matrix4,
  Vector3,
  type ColorRepresentation,
  type Material,
  type Mesh,
  type MeshStandardMaterial,
  type Object3D,
  type SkinnedMesh,
  type WebGLProgramParametersWithUniforms,
} from 'three';

// ─── Public types ────────────────────────────────────────────────────────────
export interface ClinicalSkinState {
  /** Lips, tongue, gums (0–1). */
  cyanosisCentral: number;
  /** Fingertips, nail beds, toes, ears, nose tip (0–1). */
  cyanosisPeripheral: number;
  /** Whole skin, strongest on lips and face (0–1). */
  pallor: number;
  /** Face, neck and upper chest (0–1). */
  flushing: number;
  /** Whole skin and the sclera (0–1). */
  jaundice: number;
  /** Livedo-like reticular pattern, knees and legs first (0–1). */
  mottling: number;
  /** Wet, glossy skin (0–1). */
  diaphoresis: number;
}

export type ClinicalSign = keyof ClinicalSkinState;

export const CLINICAL_SIGNS: ClinicalSign[] = [
  'cyanosisCentral', 'cyanosisPeripheral', 'pallor', 'flushing', 'jaundice', 'mottling', 'diaphoresis',
];

export const NEUTRAL_SKIN: ClinicalSkinState = {
  cyanosisCentral: 0, cyanosisPeripheral: 0, pallor: 0, flushing: 0, jaundice: 0, mottling: 0, diaphoresis: 0,
};

/** Seconds to cover ~63% of the way to a new target. */
export const DEFAULT_TIME_CONSTANTS: ClinicalSkinState = {
  cyanosisCentral: 3,
  cyanosisPeripheral: 5,
  pallor: 3,
  flushing: 2.5,
  jaundice: 30,
  mottling: 8,
  diaphoresis: 6,
};

export type MaterialKind = 'skin' | 'mucosa' | 'eye';

export interface ClinicalSkinOptions {
  /** Decide which meshes are skin / mucosa / eyes; return null to leave a mesh untouched. */
  classify?: (mesh: Mesh, root: Object3D) => MaterialKind | null;
  /** Multiply skin materials' base colour by this once (keeps the legacy healthy tint). */
  baseTint?: ColorRepresentation;
  /** Override easing time constants (seconds). */
  timeConstants?: Partial<ClinicalSkinState>;
  /** Mottling cells per body height (default 45 → ~4 cm on an adult). */
  mottleDensity?: number;
}

export interface ClinicalSkinController {
  /** Signs currently shown (after easing). */
  readonly current: Readonly<ClinicalSkinState>;
  /** Signs being eased toward. */
  readonly target: Readonly<ClinicalSkinState>;
  /** Meshes that were patched, by kind (useful for debugging). */
  readonly meshes: { skin: Mesh[]; mucosa: Mesh[]; eye: Mesh[] };
  setTarget(state: Partial<ClinicalSkinState>): void;
  /** Jump straight to these values (no easing). */
  setImmediate(state: Partial<ClinicalSkinState>): void;
  /** Advance easing; call every frame with the frame time in seconds. */
  update(deltaSeconds: number): void;
  /** Remove the shader patch and masks, restoring the original materials. */
  dispose(): void;
}

// ─── Region rules (bone name → mask weights) ─────────────────────────────────
// Channels: x = central cyanosis, y = peripheral, z = flush zone, w = mottling zone.
type Weights = [number, number, number, number];

interface Rule {
  re: RegExp;
  w: Weights;
}

// First matching rule wins, so specific patterns come first. Covers MakeHuman
// (oris*, finger2-3.L, lowerleg01.L), MetaHuman / UE (FACIAL_C_LipUpper,
// index_03_l, calf_l, ball_l), Mixamo (mixamorig:LeftHandIndex3, LeftLeg,
// LeftUpLeg, LeftForeArm) and Rigify (f_index.03.L, shin.L, upper_arm.L).
const PHALANX = (n: string) => new RegExp(`(thumb|index|middle|ring|pinky|little)[._]?0?${n}(?![0-9])`, 'i');
const BONE_RULES: Rule[] = [
  // lips (MetaHuman FACIAL_*Lip*, MakeHuman oris*); the skin around the mouth
  // (MetaHuman FACIAL_C_MouthUpper...) only gets a circumoral shadow
  { re: /lip\w*skin|mouth(?!interior)/i, w: [0.35, 0, 1, 0] },
  { re: /lip|oris|mouthinterior/i, w: [1, 0, 1, 0] },
  { re: /tongue/i, w: [1, 0, 1, 0] },
  // ears & nose tip
  { re: /(^|[^a-z])ear|earlobe/i, w: [0, 0.75, 1, 0] },
  { re: /nose_?(tip|lower)|nostril|nasal_?tip/i, w: [0, 0.55, 1, 0] },
  // fingers: distal (incl. Mixamo's 4th "end" bone) / middle / proximal phalanx
  { re: new RegExp(`${PHALANX('[34]').source}|finger\\d-3`, 'i'), w: [0, 1, 0, 0] },
  { re: new RegExp(`${PHALANX('2').source}|finger\\d-2`, 'i'), w: [0, 0.6, 0, 0] },
  { re: new RegExp(`${PHALANX('1').source}|finger\\d-1`, 'i'), w: [0, 0.25, 0, 0] },
  { re: /metacarpal|hand|wrist|palm/i, w: [0, 0.12, 0, 0.1] },
  // toes & feet
  { re: /toe|ball_[lr]$|ball[lr]$|^ball/i, w: [0, 0.85, 0, 0.5] },
  { re: /foot|ankle/i, w: [0, 0.3, 0, 0.7] },
  // legs (mottling starts around the knees)
  { re: /thigh|upperleg|upleg/i, w: [0, 0, 0, 0.9] },
  { re: /calf|shin|lowerleg|knee|(left|right)_?leg$/i, w: [0, 0, 0, 1] },
  { re: /pelvis|hip|butt|glute/i, w: [0, 0, 0, 0.3] },
  // arms
  { re: /lowerarm|forearm|elbow/i, w: [0, 0.05, 0, 0.45] },
  { re: /upper_?arm|shoulder|(left|right)_?arm$/i, w: [0, 0, 0, 0.3] },
  // chest / neck / head
  { re: /clavicle|breast|pec/i, w: [0, 0, 0.6, 0] },
  { re: /neck/i, w: [0, 0, 1, 0] },
  { re: /head|facial|jaw|cheek|chin|brow|forehead|eye|eay|ocul|orbicularis|levator|risorius|temporalis|special|nose/i, w: [0, 0, 1, 0] },
  { re: /spine|chest|torso|abdomen|belly/i, w: [0, 0, 0, 0.15] },
];

function boneWeights(name: string): Weights {
  for (const r of BONE_RULES) if (r.re.test(name)) return r.w;
  return [0, 0, 0, 0];
}

/** Weights for every bone, plus a flush share for the bone that carries the neck. */
function skeletonWeights(mesh: SkinnedMesh): Weights[] {
  const bones = mesh.skeleton?.bones ?? [];
  const out = bones.map((b) => [...boneWeights(b.name)] as Weights);
  for (const b of bones) {
    // the upper chest is whatever the neck hangs from
    if (/neck/i.test(b.name) && b.parent) {
      const p = bones.indexOf(b.parent as typeof b);
      if (p >= 0 && !/neck/i.test(bones[p].name)) out[p][2] = Math.max(out[p][2], 0.6);
    }
  }
  return out;
}

// Mottling spreads outward from the knees (the clinical mottling score: knee →
// kneecap → mid-thigh → groin → beyond), so leg vertices get their mottling
// channel from the distance to the nearest knee.
const THIGH = /thigh|upperleg|upleg/i;
const CALF = /calf|shin|lowerleg|(left|right)_?leg$/i;
const LEG = /thigh|upperleg|upleg|calf|shin|lowerleg|knee|(left|right)_?leg$|foot|ankle|toe|ball_?[lr]$|^ball|pelvis|hip/i;

interface KneeFrame {
  knees: Vector3[];
  /** Hip-to-knee length, geometry units. */
  reach: number;
}

function kneeFrame(sm: SkinnedMesh): KneeFrame | null {
  const { bones, boneInverses } = sm.skeleton;
  const m = new Matrix4();
  const posOf = (i: number) =>
    new Vector3().setFromMatrixPosition(m.copy(boneInverses[i]).invert()).applyMatrix4(sm.bindMatrixInverse);
  const knees: Vector3[] = [];
  let reach = 0;
  bones.forEach((b, i) => {
    if (!CALF.test(b.name) || !b.parent || !THIGH.test(b.parent.name)) return;
    let hip = b.parent;
    while (hip.parent && THIGH.test(hip.parent.name)) hip = hip.parent;
    const h = bones.indexOf(hip as typeof b);
    if (h < 0) return;
    const knee = posOf(i);
    knees.push(knee);
    reach = Math.max(reach, knee.distanceTo(posOf(h)));
  });
  return knees.length && reach > 1e-6 ? { knees, reach } : null;
}

// ─── Mesh classification ─────────────────────────────────────────────────────
// Props, clothes and bedding, matched on the mesh, its material and its parents
// (multi-material glTF meshes load as a group whose children are unnamed).
const NOT_PATIENT = /((^|[^a-z])ett([^a-z]|$)|tube|bed|laryngo|blade|cloth|sheet|drape|gown|shirt|pants|trouser|blanket|pillow|monitor|(^|[^a-z])mask|cuff|electrode|shoe|sock|glove)/i;
const HAIR = /(eyelash|lash|eyebrow|brow|hair|short0|beard|mo?ustache|groom|fuzz)/i;
const FILMS = /(eyeshell|eye_?shell|eyeedge|eye_?edge|lacrimal|cornea|occlusion|tear|saliva|cartilage)/i;
const MUCOSA = /(tongue|gum|teeth|tooth|mouth)/i;
const EYE = /(eyeball|eye_?(l|r|left|right)([^a-z]|$)|eyeleft|eyeright|sclera|high-?poly|^eye)/i;
const SKIN = /(body|skin|head|face|human)/i;

function materialsOf(mesh: Mesh): Material[] {
  return Array.isArray(mesh.material) ? mesh.material : [mesh.material];
}

function ownNames(mesh: Mesh): string {
  return [mesh.name, ...materialsOf(mesh).map((m) => m?.name ?? '')].join(' ');
}

function ancestorNames(obj: Object3D, root?: Object3D): string {
  const out: string[] = [];
  for (let p = obj.parent; p && p !== root; p = p.parent) out.push(p.name);
  return out.join(' ');
}

function isHumanoidSkinned(mesh: Mesh): boolean {
  const sm = mesh as SkinnedMesh;
  return !!sm.isSkinnedMesh && !!sm.skeleton?.bones.some((b) => /spine|neck|head/i.test(b.name));
}

/**
 * Default rule: name-based. Meshes that look like props, clothes, hair or
 * transparent eye/mouth films are skipped; tongue and gums are mucosa, eyeballs
 * are eyes, body/head/face/skin is skin.
 */
export function defaultClassify(mesh: Mesh, root?: Object3D): MaterialKind | null {
  const names = ownNames(mesh);
  if (NOT_PATIENT.test(names) || NOT_PATIENT.test(ancestorNames(mesh, root))) return null;
  if (HAIR.test(names) || FILMS.test(names)) return null;
  if (MUCOSA.test(names)) return 'mucosa';
  if (EYE.test(names)) return 'eye';
  if (SKIN.test(names)) return 'skin';
  return null;
}

// ─── Mask attribute ──────────────────────────────────────────────────────────
const MASK_ATTR = 'clinicalMask';
/**
 * Optional painted mask shipped inside the GLB as a custom vertex attribute
 * `_CLINICAL_MASK` (VEC4: central cyanosis, peripheral, flush zone, mottling
 * zone). three.js loads it as `_clinical_mask`; when present it replaces the
 * bone-derived mask, for rigs without lip/finger bones (e.g. Mixamo faces).
 */
export const AUTHORED_MASK_ATTR = '_clinical_mask';

type AnyAttribute = Pick<BufferAttribute, 'count' | 'itemSize' | 'getX' | 'getY' | 'getZ' | 'getW'>;

/** Component read that also works on interleaved / quantized (meshopt) attributes. */
function comp(attr: AnyAttribute, index: number, k: number): number {
  switch (k) {
    case 0: return attr.getX(index);
    case 1: return attr.getY(index);
    case 2: return attr.getZ(index);
    default: return attr.getW(index);
  }
}

function buildMask(mesh: Mesh, kind: MaterialKind): BufferAttribute {
  const geo = mesh.geometry;
  const count = geo.getAttribute('position').count;
  const data = new Float32Array(count * 4);
  if (kind !== 'skin') {
    // mucosa: whole mesh is "central"; eyes only use global signs
    for (let v = 0; v < count; v++) data[v * 4] = kind === 'mucosa' ? 1 : 0;
    return new BufferAttribute(data, 4);
  }
  const authored = geo.getAttribute(AUTHORED_MASK_ATTR) as AnyAttribute | undefined;
  if (authored) {
    const n = Math.min(4, authored.itemSize);
    for (let v = 0; v < count; v++) for (let k = 0; k < n; k++) data[v * 4 + k] = comp(authored, v, k);
    return new BufferAttribute(data, 4);
  }
  const sm = mesh as SkinnedMesh;
  const si = geo.getAttribute('skinIndex') as AnyAttribute | undefined;
  const sw = geo.getAttribute('skinWeight') as AnyAttribute | undefined;
  if (!sm.isSkinnedMesh || !si || !sw || !sm.skeleton) {
    return new BufferAttribute(data, 4); // unrigged skin: global signs only
  }
  const bw = skeletonWeights(sm);
  const isLeg = sm.skeleton.bones.map((b) => LEG.test(b.name));
  const knees = kneeFrame(sm);
  const pos = geo.getAttribute('position') as AnyAttribute;
  const p = new Vector3();
  const n = Math.min(4, si.itemSize);
  for (let v = 0; v < count; v++) {
    let a = 0, b = 0, c = 0, d = 0, leg = 0, other = 0, total = 0;
    for (let k = 0; k < n; k++) {
      const w = comp(sw, v, k);
      if (w <= 0) continue;
      const idx = comp(si, v, k);
      const bone = bw[idx];
      total += w;
      if (!bone) continue;
      a += w * bone[0];
      b += w * bone[1];
      c += w * bone[2];
      d += w * bone[3];
      if (isLeg[idx]) leg += w;
      else other += w * bone[3];
    }
    const s = total > 0 ? 1 / total : 0;
    data[v * 4] = Math.min(1, a * s);
    data[v * 4 + 1] = Math.min(1, b * s);
    data[v * 4 + 2] = Math.min(1, c * s);
    if (knees) {
      // 1 at the knee, fading with distance; elsewhere a late-spread share
      p.set(pos.getX(v), pos.getY(v), pos.getZ(v));
      let dist = Infinity;
      for (const kp of knees.knees) dist = Math.min(dist, p.distanceTo(kp));
      const near = Math.max(0, 1 - dist / (1.2 * knees.reach));
      data[v * 4 + 3] = Math.min(1, leg * s * near + 0.35 * other * s);
    } else {
      data[v * 4 + 3] = Math.min(1, d * s);
    }
  }
  return new BufferAttribute(data, 4);
}

// ─── Shader patch ────────────────────────────────────────────────────────────
const VERT_DECL = /* glsl */ `
attribute vec4 ${MASK_ATTR};
varying vec4 vClinMask;
varying vec3 vClinPos;
`;

const VERT_MAIN = /* glsl */ `
vClinMask = ${MASK_ATTR};
vClinPos = position;
`;

const FRAG_DECL = /* glsl */ `
uniform float uCyanC;
uniform float uCyanP;
uniform float uPallor;
uniform float uFlush;
uniform float uJaund;
uniform float uMottle;
uniform float uSweat;
uniform float uClinKind;     // 0 skin, 1 mucosa, 2 eye
uniform float uMottleScale;
uniform float uLipRef;       // typical skin redness of this model, -1 = unknown
varying vec4 vClinMask;
varying vec3 vClinPos;

vec3 clinHash3(vec3 p) {
  p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)));
  return fract(sin(p) * 43758.5453123);
}

// Distances to the nearest and second-nearest Voronoi feature points.
vec2 clinCells(vec3 p) {
  vec3 ip = floor(p);
  vec3 fp = fract(p);
  float f1 = 8.0, f2 = 8.0;
  for (int z = -1; z <= 1; z++)
  for (int y = -1; y <= 1; y++)
  for (int x = -1; x <= 1; x++) {
    vec3 g = vec3(float(x), float(y), float(z));
    vec3 r = g + clinHash3(ip + g) - fp;
    float d = dot(r, r);
    if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) { f2 = d; }
  }
  return sqrt(vec2(f1, f2));
}

float clinNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n = dot(i, vec3(1.0, 57.0, 113.0));
  vec4 a = fract(sin(vec4(n, n + 1.0, n + 57.0, n + 58.0)) * 43758.5453);
  vec4 b = fract(sin(vec4(n + 113.0, n + 114.0, n + 170.0, n + 171.0)) * 43758.5453);
  vec4 l = mix(a, b, f.z);
  vec2 e = mix(l.xz, l.yw, f.x);
  return mix(e.x, e.y, f.y);
}

// Irregular violaceous net with blotchy patches (livedo-like mottling).
float clinReticular(vec3 p) {
  vec3 w = vec3(clinNoise(p * 0.45), clinNoise(p * 0.45 + 17.3), clinNoise(p * 0.45 + 31.7)) - 0.5;
  vec2 f = clinCells(p + w * 1.4);
  float width = mix(0.06, 0.32, clinNoise(p * 0.3 + 5.1));
  float net = 1.0 - smoothstep(0.0, width, f.y - f.x);
  float blotch = smoothstep(0.45, 0.8, clinNoise(p * 0.22 + 9.7));
  return clamp(net * (0.5 + 0.5 * clinNoise(p * 0.8 + 3.3)) + blotch * 0.45, 0.0, 1.0);
}

vec3 clinicalSkin(vec3 c) {
  vec4 m = vClinMask;
  float L = dot(c, vec3(0.2126, 0.7152, 0.0722));
  bool isSkin = uClinKind < 0.5;
  bool isMucosa = uClinKind > 0.5 && uClinKind < 1.5;
  bool isEye = uClinKind > 1.5;

  if (isEye) {
    // only the pale, grey-white sclera, never the coloured iris or the pupil
    float hi = max(c.r, max(c.g, c.b));
    float sat = (hi - min(c.r, min(c.g, c.b))) / max(hi, 1e-4);
    float sclera = smoothstep(0.1, 0.25, L) * (1.0 - smoothstep(0.15, 0.4, sat));
    c = mix(c, c * vec3(1.05, 0.92, 0.42), uJaund * 0.75 * sclera);
    c = mix(c, vec3(L) * vec3(1.0, 0.98, 0.96), uPallor * 0.25 * sclera);
    return c;
  }

  float region = 1.0;
  if (isMucosa) {
    // gums and tongue are red; teeth are not, so teeth stay white
    region = smoothstep(0.03, 0.15, c.r - 0.5 * (c.g + c.b));
  }

  // lips are redder than the model's own skin: full strength there, a
  // circumoral shadow around them
  float chroma = (c.r - c.g) / max(c.r, 1e-4);
  float lip = uLipRef < 0.0 ? 1.0 : smoothstep(uLipRef + 0.03, uLipRef + 0.09, chroma);

  // pallor: desaturate, cooler, a little lighter; strongest on lips and face
  float pal = uPallor * (isSkin ? 0.7 + 0.3 * max(m.x, m.z) : region);
  vec3 pale = vec3(L) * vec3(1.03, 1.0, 0.97) * 1.12 + vec3(0.015);
  c = mix(c, pale, clamp(pal * 0.65, 0.0, 1.0));

  // flushing: face, neck, upper chest
  float fl = uFlush * (isSkin ? m.z : region * 0.6);
  c = mix(c, c * vec3(1.28, 0.80, 0.78), clamp(fl * 0.75, 0.0, 1.0));

  // jaundice: everywhere on skin, a little on mucosa
  float ja = uJaund * (isSkin ? 1.0 : 0.35 * region);
  c = mix(c, c * vec3(1.07, 0.97, 0.52), clamp(ja * 0.7, 0.0, 1.0));

  // cyanosis: dusky blue-violet that keeps the skin's light and shadow
  float cy = isSkin
    ? clamp(uCyanC * m.x * mix(0.3, 1.0, lip) + uCyanP * m.y, 0.0, 1.0)
    : uCyanC * region;
  vec3 dusky = vec3(0.22, 0.25, 0.55) * (L * 1.35 + 0.03);
  c = mix(c, dusky, cy * 0.85);
  if (isSkin) {
    // severe central cyanosis greys the whole skin a little
    c = mix(c, c * vec3(0.86, 0.9, 1.06), uCyanC * 0.3);
  }

  // mottling: starts at the knees and spreads outward as it worsens
  // (≈0.2 knee, 0.5 mid-thigh, 0.85 groin, 1 beyond)
  if (isSkin && uMottle > 0.001) {
    float edge0 = 1.0 - uMottle * 1.05;
    float zone = smoothstep(edge0, edge0 + 0.12, m.w);
    float net = clinReticular(vClinPos * uMottleScale);
    float mot = zone * net * (0.55 + 0.45 * min(1.0, uMottle * 2.0));
    c = mix(c, c * vec3(0.6, 0.47, 0.78), clamp(mot, 0.0, 1.0));
    c = mix(c, pale, zone * (1.0 - net) * 0.12);   // paler skin between the patches
  }

  // diaphoresis: wet skin reads slightly darker
  if (isSkin) c *= 1.0 - 0.05 * uSweat;
  return c;
}

// Diaphoresis: a thin wet film plus beads of sweat, most on face and chest.
float clinicalRoughness(float r) {
  if (uClinKind > 0.5 || uSweat < 0.001) return r;
  float zone = 0.55 + 0.45 * vClinMask.z;
  float film = uSweat * zone;
  r = mix(r, r * 0.6, film);
  vec2 f = clinCells(vClinPos * uMottleScale * 9.0);
  float bead = 1.0 - smoothstep(0.12, 0.38, f.x);
  return mix(r, 0.12, clamp(film * bead, 0.0, 1.0));
}
`;

const FRAG_COLOR = /* glsl */ `
#include <color_fragment>
diffuseColor.rgb = clinicalSkin(diffuseColor.rgb);
`;

const FRAG_ROUGH = /* glsl */ `
#include <roughnessmap_fragment>
roughnessFactor = clinicalRoughness(roughnessFactor);
`;

interface SharedUniforms {
  uCyanC: { value: number };
  uCyanP: { value: number };
  uPallor: { value: number };
  uFlush: { value: number };
  uJaund: { value: number };
  uMottle: { value: number };
  uSweat: { value: number };
}

const UNIFORM_OF: Record<ClinicalSign, keyof SharedUniforms> = {
  cyanosisCentral: 'uCyanC',
  cyanosisPeripheral: 'uCyanP',
  pallor: 'uPallor',
  flushing: 'uFlush',
  jaundice: 'uJaund',
  mottling: 'uMottle',
  diaphoresis: 'uSweat',
};

const KIND_VALUE: Record<MaterialKind, number> = { skin: 0, mucosa: 1, eye: 2 };

interface Patched {
  material: Material;
  onBeforeCompile: Material['onBeforeCompile'];
  customProgramCacheKey: Material['customProgramCacheKey'];
  color?: Color;
}

function isPatchable(m: Material | undefined): m is MeshStandardMaterial {
  return !!m && (m as MeshStandardMaterial).isMeshStandardMaterial === true;
}

// ─── Skin-tone reference ─────────────────────────────────────────────────────
const srgbToLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

/**
 * Typical redness, (r − g) / r in linear colour, of the face and neck skin
 * outside the mouth, read from the material's colour texture at the vertices.
 * The shader treats texels clearly redder than this as lips, which works for
 * any skin tone. Returns -1 when the texture can't be read (lip gating off).
 */
function skinRedness(mesh: Mesh, mat: MeshStandardMaterial): number {
  const img = mat.map?.image as CanvasImageSource & { width?: number; height?: number } | undefined;
  const geo = mesh.geometry;
  const uv = geo.getAttribute('uv') as AnyAttribute | undefined;
  const mask = geo.getAttribute(MASK_ATTR) as BufferAttribute | undefined;
  if (!img || !img.width || !img.height || !uv || !mask || typeof document === 'undefined') return -1;
  try {
    const scale = Math.min(1, 1024 / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return -1;
    ctx.drawImage(img, 0, 0, w, h);
    const px = ctx.getImageData(0, 0, w, h).data;
    const map = mat.map!;
    map.updateMatrix();
    const vc = mat.vertexColors ? (geo.getAttribute('color') as AnyAttribute | undefined) : undefined;
    const t = new Vector3();
    const values: number[] = [];
    for (let v = 0; v < mask.count; v++) {
      // face / neck skin away from the mouth
      if (mask.getZ(v) < 0.5 || mask.getX(v) > 0.05) continue;
      t.set(uv.getX(v), uv.getY(v), 1).applyMatrix3(map.matrix);
      let x = t.x - Math.floor(t.x);
      let y = t.y - Math.floor(t.y);
      if (map.flipY) y = 1 - y;
      x = Math.min(w - 1, Math.floor(x * w));
      y = Math.min(h - 1, Math.floor(y * h));
      const i = (y * w + x) * 4;
      let r = srgbToLinear(px[i] / 255) * mat.color.r;
      let g = srgbToLinear(px[i + 1] / 255) * mat.color.g;
      if (vc) {
        r *= vc.getX(v);
        g *= vc.getY(v);
      }
      if (r > 1e-3) values.push((r - g) / r);
    }
    if (values.length < 16) return -1;
    values.sort((a, b) => a - b);
    return values[Math.floor(values.length * 0.5)];
  } catch {
    return -1; // tainted canvas, compressed texture…
  }
}

// Materials currently patched by any live controller (one owner each).
const OWNED = new WeakSet<Material>();
const MARK = 'clinicalSkin(';

// ─── Install ─────────────────────────────────────────────────────────────────
export function installClinicalSkin(root: Object3D, options: ClinicalSkinOptions = {}): ClinicalSkinController {
  const classify = options.classify ?? defaultClassify;
  const tc: ClinicalSkinState = { ...DEFAULT_TIME_CONSTANTS, ...(options.timeConstants ?? {}) };
  const current: ClinicalSkinState = { ...NEUTRAL_SKIN };
  const target: ClinicalSkinState = { ...NEUTRAL_SKIN };
  const shared: SharedUniforms = {
    uCyanC: { value: 0 }, uCyanP: { value: 0 }, uPallor: { value: 0 }, uFlush: { value: 0 },
    uJaund: { value: 0 }, uMottle: { value: 0 }, uSweat: { value: 0 },
  };
  const meshes: ClinicalSkinController['meshes'] = { skin: [], mucosa: [], eye: [] };
  const patched = new Map<Material, Patched>();
  const addedMasks: Mesh[] = [];
  const tint = options.baseTint !== undefined ? new Color(options.baseTint) : null;

  root.updateWorldMatrix(true, true);

  const found: Array<{ mesh: Mesh; kind: MaterialKind }> = [];
  const candidates: Mesh[] = [];
  root.traverse((obj) => {
    const mesh = obj as Mesh;
    if (!mesh.isMesh || !mesh.geometry?.getAttribute('position')) return;
    if (!materialsOf(mesh).some(isPatchable)) return;
    candidates.push(mesh);
    const kind = classify(mesh, root);
    if (kind) found.push({ mesh, kind });
  });
  // Nothing named like skin: fall back to skinned meshes on a humanoid skeleton
  // that aren't props, hair or eyes.
  if (!options.classify && !found.some((f) => f.kind === 'skin')) {
    for (const mesh of candidates) {
      if (found.some((f) => f.mesh === mesh) || !isHumanoidSkinned(mesh)) continue;
      const names = ownNames(mesh);
      if (NOT_PATIENT.test(names) || NOT_PATIENT.test(ancestorNames(mesh, root))) continue;
      if (HAIR.test(names) || FILMS.test(names) || EYE.test(names)) continue;
      found.push({ mesh, kind: 'skin' });
    }
  }

  // Mottling cell size: `mottleDensity` cells along the body's longest side,
  // converted into each mesh's own (possibly quantized) vertex space.
  const bodyBox = new Box3();
  const meshBox = new Box3();
  for (const { mesh, kind } of found) {
    if (kind !== 'skin') continue;
    mesh.geometry.computeBoundingBox();
    if (mesh.geometry.boundingBox) bodyBox.union(meshBox.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld));
  }
  const bodySize = bodyBox.isEmpty() ? 1 : Math.max(...bodyBox.getSize(new Vector3()).toArray(), 1e-4);
  const density = options.mottleDensity ?? 45;

  for (const { mesh, kind } of found) {
    const mats = materialsOf(mesh).filter((m) => isPatchable(m) && (patched.has(m) || !OWNED.has(m)));
    if (!mats.length) continue; // already driven by another controller
    if (!mesh.geometry.getAttribute(MASK_ATTR)) {
      mesh.geometry.setAttribute(MASK_ATTR, buildMask(mesh, kind));
      addedMasks.push(mesh);
    }
    meshes[kind].push(mesh);
    const mottleScale = (density / bodySize) * mesh.matrixWorld.getMaxScaleOnAxis();
    for (const mat of mats as MeshStandardMaterial[]) {
      if (patched.has(mat)) continue;
      OWNED.add(mat);
      const entry: Patched = {
        material: mat,
        onBeforeCompile: mat.onBeforeCompile,
        customProgramCacheKey: mat.customProgramCacheKey,
      };
      if (tint && kind === 'skin') {
        entry.color = mat.color.clone();
        mat.color.copy(tint);
      }
      const kindValue = KIND_VALUE[kind];
      const lipRef = kind === 'skin' ? skinRedness(mesh, mat) : -1;
      const previous = mat.onBeforeCompile;
      mat.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms, renderer) => {
        previous?.call(mat, shader, renderer);
        Object.assign(shader.uniforms, shared, {
          uClinKind: { value: kindValue },
          uMottleScale: { value: mottleScale },
          uLipRef: { value: lipRef },
        });
        if (shader.fragmentShader.includes(MARK)) return;
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', `#include <common>\n${VERT_DECL}`)
          .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_MAIN}`);
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>\n${FRAG_DECL}`)
          .replace('#include <color_fragment>', FRAG_COLOR)
          .replace('#include <roughnessmap_fragment>', FRAG_ROUGH);
      };
      const prevKey = mat.customProgramCacheKey.bind(mat);
      mat.customProgramCacheKey = () => `${prevKey()}|clinicalSkin:${kind}`;
      mat.needsUpdate = true;
      patched.set(mat, entry);
    }
  }

  const push = () => {
    for (const k of CLINICAL_SIGNS) shared[UNIFORM_OF[k]].value = current[k];
  };

  const clamp01 = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0);

  return {
    current,
    target,
    meshes,
    setTarget(state) {
      for (const k of CLINICAL_SIGNS) if (state[k] !== undefined) target[k] = clamp01(state[k] as number);
    },
    setImmediate(state) {
      for (const k of CLINICAL_SIGNS) {
        if (state[k] !== undefined) current[k] = target[k] = clamp01(state[k] as number);
      }
      push();
    },
    update(dt) {
      const step = Math.max(0, Math.min(dt, 0.5));
      for (const k of CLINICAL_SIGNS) {
        const a = 1 - Math.exp(-step / Math.max(tc[k], 1e-3));
        current[k] += (target[k] - current[k]) * a;
        if (Math.abs(target[k] - current[k]) < 1e-4) current[k] = target[k];
      }
      push();
    },
    dispose() {
      for (const p of patched.values()) {
        OWNED.delete(p.material);
        p.material.onBeforeCompile = p.onBeforeCompile;
        p.material.customProgramCacheKey = p.customProgramCacheKey;
        if (p.color && (p.material as MeshStandardMaterial).color) (p.material as MeshStandardMaterial).color.copy(p.color);
        p.material.needsUpdate = true;
      }
      patched.clear();
      for (const m of addedMasks) m.geometry.deleteAttribute(MASK_ATTR);
      addedMasks.length = 0;
    },
  };
}

// ─── Physiology → signs ──────────────────────────────────────────────────────
const clamp01 = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0);

/** 0 below edge0, 1 above edge1, smooth in between (edges may be reversed). */
export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Central cyanosis from oxygen saturation and haemoglobin.
 * Visible cyanosis needs roughly 5 g/dL of deoxygenated Hb in the capillaries,
 * about 3 g/dL arterial: an anaemic patient can desaturate without looking
 * blue, a polycythaemic one turns blue at higher saturations.
 */
export function cyanosisFromSaturation(spo2Percent: number, hbGdl: number): number {
  const deoxy = hbGdl * (1 - clamp01(spo2Percent / 100));
  return smoothstep(2.2, 5.5, deoxy);
}

/** The subset of OR.sim's PatientState this mapping reads. */
export interface SkinPhysiology {
  spo2: number;
  map: number;
  temp: number;
  cyanosis: number;
  pallor: number;
  flushing: number;
  sweating: boolean;
  isArrested: boolean;
  status?: 'alive' | 'dead';
  co?: number;
  svr?: number;
}

export interface SkinExtras {
  /** g/dL. When given, central cyanosis follows deoxygenated Hb instead of the engine's value. */
  hb?: number;
  /** Total bilirubin, mg/dL (visible jaundice from ~2.5–3). */
  bilirubin?: number;
  /** Direct override 0–1. */
  jaundice?: number;
}

/** Map OR.sim patient state to skin signs. */
export function clinicalSkinFromPatient(s: SkinPhysiology, extra: SkinExtras = {}): ClinicalSkinState {
  const arrest = s.isArrested || s.status === 'dead' ? 1 : 0;
  const central = extra.hb !== undefined
    ? cyanosisFromSaturation(s.spo2, extra.hb)
    : clamp01(s.cyanosis);

  // low flow / vasoconstriction / cold → peripheral cyanosis and mottling
  const lowFlow = Math.max(
    smoothstep(62, 40, s.map),
    s.co !== undefined && s.co > 0 ? smoothstep(3.0, 1.5, s.co) : 0,
    s.svr !== undefined && s.svr > 0 ? smoothstep(1600, 2600, s.svr) : 0,
  );
  const cold = smoothstep(35.5, 33, s.temp);
  const peripheral = clamp01(Math.max(central, 0.75 * lowFlow, 0.6 * cold, arrest * 0.9));
  const mottling = clamp01(Math.max(smoothstep(58, 35, s.map) * Math.max(lowFlow, 0.6), arrest * 0.8));

  const jaundice = extra.jaundice !== undefined
    ? clamp01(extra.jaundice)
    : extra.bilirubin !== undefined ? smoothstep(2.5, 12, extra.bilirubin) : 0;

  return {
    cyanosisCentral: clamp01(Math.max(central, arrest * 0.85)),
    cyanosisPeripheral: peripheral,
    pallor: clamp01(Math.max(s.pallor, arrest * 0.6)),
    flushing: clamp01(Math.max(s.flushing, 0.5 * smoothstep(38.3, 40, s.temp))),
    jaundice,
    mottling,
    diaphoresis: s.sweating && !arrest ? 1 : 0,
  };
}
