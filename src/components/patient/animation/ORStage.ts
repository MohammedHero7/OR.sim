/* Runs the operating room around the patient: equipment, clinicians' hands,
 * hoses, the ventilator and the camera. Plain three.js, no React, so the
 * simulator and the animation preview share it. */
import {
  AnimationAction, AnimationClip, AnimationMixer, BufferGeometry, CatmullRomCurve3, Group, LoopOnce, MathUtils, Mesh, MeshStandardMaterial,
  Object3D, PerspectiveCamera, Plane, PointLight, Quaternion, TubeGeometry, Vector3,
} from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { PatientState } from '../../../types';
import type { AnchorName } from './ptRig';
import { breathPattern } from './breathing';
import { PatientBody } from './PatientBody';
import {
  DEVICE_CLIPS, DEVICE_POSE, DEVICE_PROPS, SEQUENCES, deviceChange,
  type CameraView, type Device, type Sequence, type SequenceName, type Step,
} from './sequences';

export type ViewChoice = 'auto' | 'wide' | 'airway' | 'chest';

const FLOATING = ['Mask', 'Bag', 'Laryngoscope', 'ETT', 'Scalpel', 'Bougie', 'CricTube', 'Incision', 'Needle', 'Cannula', 'PadR', 'PadL', 'Syringe'];

/** Tools that go inside the patient are cut off this far below the skin, so
 *  they never show through a face or neck shaped differently. */
const INSIDE: [AnchorName, number, string[]][] = [
  ['mouth', 0.035, ['Laryngoscope', 'ETT']],
  ['neck', 0.012, ['Scalpel', 'Bougie', 'CricTube']],
];

/** One pair of hands doing one job at a time. */
class Crew {
  readonly root: Group;
  private mixer: AnimationMixer;
  private current: Partial<Record<'l' | 'r', AnimationAction>> = {};
  private models: Record<'l' | 'r', Object3D>;
  anchor: AnchorName = 'mouth';
  constructor(source: Object3D, private clips: Map<string, AnimationClip>) {
    this.root = cloneSkinned(source) as Group;
    this.mixer = new AnimationMixer(this.root);
    this.models = { l: this.root.getObjectByName('HandL_model')!, r: this.root.getObjectByName('HandR_model')! };
    this.root.traverse((o) => { o.frustumCulled = false; });
    this.clear();
  }
  play(clip: string, anchor: AnchorName, which: 'l' | 'r' | 'both', at = 0): AnimationAction | null {
    const c = this.clips.get(clip);
    if (!c) return null;
    const a = this.mixer.clipAction(c);
    this.anchor = anchor;
    for (const side of which === 'both' ? (['l', 'r'] as const) : [which]) {
      if (this.current[side] && this.current[side] !== a) this.current[side]!.stop();
      this.current[side] = a;
      this.models[side].visible = true;
    }
    a.setLoop(LoopOnce, 1);
    a.clampWhenFinished = true;
    a.reset().play();
    a.time = at;
    return a;
  }
  /** Shows a clip frozen at a time the caller controls. */
  scrub(clip: string, anchor: AnchorName, which: 'l' | 'r' | 'both', time: number): void {
    const c = this.clips.get(clip);
    if (!c) return;
    const a = this.mixer.clipAction(c);
    const side = which === 'both' ? 'l' : which;
    if (this.current[side] !== a || !a.isScheduled()) this.play(clip, anchor, which);
    a.paused = true;
    a.time = time;
  }
  clear(side?: 'l' | 'r'): void {
    for (const s of side ? [side] : (['l', 'r'] as const)) {
      this.models[s].visible = false;
      const other = s === 'l' ? 'r' : 'l';
      if (this.current[s] !== this.current[other]) this.current[s]?.stop();
      this.current[s] = undefined;
    }
  }
  update(dt: number): void {
    this.mixer.update(dt);
  }
}

/** Runs sequences one after another. */
class Track {
  private queue: SequenceName[] = [];
  private time = 0;
  private next = 0;
  active: SequenceName | null = null;
  constructor(private run: (step: Step, late: number) => void) {}
  get busy(): boolean {
    return this.active !== null || this.queue.length > 0;
  }
  add(...names: SequenceName[]): void {
    this.queue.push(...names);
  }
  replace(...names: SequenceName[]): void {
    this.queue = names;
    this.active = null;
  }
  update(dt: number): void {
    if (!this.active) {
      const name = this.queue.shift();
      if (!name) return;
      this.active = name;
      this.time = 0;
      this.next = 0;
    } else {
      this.time += dt;
    }
    const { steps, duration }: Sequence = SEQUENCES[this.active];
    while (this.next < steps.length && steps[this.next].at <= this.time) {
      const step = steps[this.next++];
      this.run(step, this.time - step.at);
    }
    if (this.next >= steps.length && this.time >= duration) this.active = null;
  }
}

/** A hose that hangs between two moving points. */
class Hose {
  readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>;
  private a = new Vector3(Infinity);
  private b = new Vector3(Infinity);
  constructor(material: MeshStandardMaterial, private radius: number, private bend: (a: Vector3, b: Vector3) => Vector3[], private segments = 40) {
    this.mesh = new Mesh(new BufferGeometry(), material);
    this.mesh.frustumCulled = false;
  }
  set(a: Vector3, b: Vector3): void {
    if (a.distanceToSquared(this.a) + b.distanceToSquared(this.b) < 1e-7) return;
    this.a.copy(a);
    this.b.copy(b);
    this.mesh.geometry.dispose();
    this.mesh.geometry = new TubeGeometry(new CatmullRomCurve3([a, ...this.bend(a, b), b], false, 'centripetal'), this.segments, this.radius, 8, false);
  }
}

const smooth = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

/** The renderer needs `localClippingEnabled = true`. */
export class ORStage {
  readonly root = new Group();
  readonly body: PatientBody;
  private nodes = new Map<string, Object3D>();
  private anchorNodes = new Map<AnchorName, Object3D>();
  private clips: Map<string, AnimationClip>;
  private mixer: AnimationMixer;
  /** Latest action per moving object, so an old clip never fights a new one. */
  private playing = new Map<string, AnimationAction>();
  private airwayCrew: Crew;
  private chestCrew: Crew;
  private airway: Track;
  private chest: Track;
  private drugs: Track;
  private device: Device = 'none';
  private seen = new Set<string>();
  private seenDrugs = new Set<string>();
  private started = false;
  private padsOn = false;
  private cprSeconds = 0;
  private cprPause = 0;
  private flash = 0;
  private light = new PointLight('#cfe6ff', 0, 4);
  private circuit: Hose[];
  private leads: Hose[];
  private lines: Hose[];
  private circuitEnd = new Vector3();
  private circuitOn = 0;
  private pillow = 0;
  private bagCrewOn = false;
  private cuts: { down: Plane; beyond: Plane | null; anchor: AnchorName; depth: number }[] = [];
  private lastView: { view: CameraView; until: number } = { view: 'default', until: 0 };
  private clock = 0;
  private shift = new Vector3();
  private position = new Vector3();
  private target = new Vector3();
  private cameraReady = false;
  private filming: SequenceName | undefined;
  private camera: CameraView = 'default';
  view: ViewChoice = 'auto';
  /** Colour for a drug's syringe label. */
  labelColour: (drug: string) => string | null = () => '#ffffff';

  constructor(patient: Object3D, patientClips: Map<string, AnimationClip>, propsScene: Object3D, propClips: AnimationClip[]) {
    this.body = new PatientBody(patient, patientClips);
    this.clips = new Map(propClips.map((c) => [c.name, c]));
    const source = cloneSkinned(propsScene);
    const handSource = source.getObjectByName('Hands')!;
    handSource.removeFromParent();
    this.root.add(source);
    // Own copies of materials that change while running.
    source.traverse((o) => {
      this.nodes.set(o.name, o);
      const m = o as Mesh;
      if (m.isMesh && /^(SyringeLabel|DefibShockButton|PadRMark|PadLMark)$/.test(m.name)) m.material = (m.material as MeshStandardMaterial).clone();
    });
    for (const name of Object.keys(this.body.anchors) as AnchorName[]) {
      const n = this.nodes.get(`anchor_${name}`);
      if (n) this.anchorNodes.set(name, n);
    }
    FLOATING.forEach((n) => this.show(n, false));
    for (const [anchor, depth, names] of INSIDE) {
      // Tools for the neck turn toward the chest under the skin, so nothing
      // past the incision is drawn either.
      const down = new Plane();
      const beyond = anchor === 'neck' ? new Plane() : null;
      this.cuts.push({ down, beyond, anchor, depth });
      names.forEach((n) => this.nodes.get(n)?.traverse((o) => {
        const m = o as Mesh;
        if (!m.isMesh) return;
        m.material = (m.material as MeshStandardMaterial).clone();
        m.material.clippingPlanes = beyond ? [down, beyond] : [down];
      }));
    }
    this.mixer = new AnimationMixer(source);
    this.airwayCrew = new Crew(handSource, this.clips);
    this.chestCrew = new Crew(handSource, this.clips);
    this.root.add(this.airwayCrew.root, this.chestCrew.root, this.light);
    this.airway = new Track((s, late) => this.step(s, late, this.airwayCrew));
    this.chest = new Track((s, late) => this.step(s, late, this.chestCrew));
    this.drugs = new Track((s, late) => this.step(s, late, null));

    const tubing = new MeshStandardMaterial({ name: 'Tubing', color: '#d5e4ea', roughness: 0.4, transparent: true, opacity: 0.85 });
    const wire = new MeshStandardMaterial({ name: 'Wire', color: '#3b444b', roughness: 0.6 });
    const iv = new MeshStandardMaterial({ name: 'IVLine', color: '#e6f1f5', roughness: 0.3 });
    const limb = (side: number) => (a: Vector3, b: Vector3) => {
      // Up out of the mask, over the patient's right shoulder side, then down.
      const out = new Vector3(side * 0.4 - 0.6, 0.55, -0.25).normalize();
      return [a.clone().addScaledVector(out, 0.07), a.clone().lerp(b, 0.5).add(new Vector3(side * 0.05, 0.02 + side * 0.03, side * 0.05)), b.clone().add(new Vector3(0.09, -0.01, 0.09))];
    };
    this.circuit = [new Hose(tubing, 0.0105, limb(1)), new Hose(tubing, 0.0105, limb(-1))];
    const droop = (drop: number) => (a: Vector3, b: Vector3) => [a.clone().lerp(b, 0.12).add(new Vector3(0, 0.02, 0)), a.clone().lerp(b, 0.55).add(new Vector3(0, -drop, 0))];
    this.leads = [new Hose(wire, 0.0024, droop(0.02)), new Hose(wire, 0.0024, droop(0.05))];
    this.lines = [new Hose(iv, 0.002, droop(0.25)), new Hose(iv, 0.002, (a, b) => [a.clone().add(new Vector3(0.01, -0.02, 0.05)), a.clone().lerp(b, 0.6).add(new Vector3(0.04, -0.015, 0))])];
    [...this.circuit, ...this.leads, ...this.lines].forEach((h) => this.root.add(h.mesh));
    this.leads.forEach((h) => { h.mesh.visible = false; });
    this.placeAnchors();
    this.circuitEnd.copy(this.parkedCircuit());
  }

  private show(name: string, visible: boolean): void {
    const o = this.nodes.get(name);
    if (o) o.visible = visible;
  }

  private playProp(name: string, at = 0): void {
    const clip = this.clips.get(name);
    if (!clip) return;
    const a = this.mixer.clipAction(clip);
    for (const track of clip.tracks) {
      const object = track.name;
      const old = this.playing.get(object);
      if (old && old !== a) old.stop();
      this.playing.set(object, a);
    }
    a.setLoop(LoopOnce, 1);
    a.clampWhenFinished = true;
    a.reset().play();
    a.time = Math.min(at, clip.duration);
  }

  private step(s: Step, late: number, crew: Crew | null): void {
    s.show?.forEach((n) => this.show(n, true));
    s.hide?.forEach((n) => this.show(n, false));
    s.play?.forEach((n) => this.playProp(n, late));
    if (s.pose) this.body.hold(s.pose);
    if (crew && s.hands === null) crew.clear();
    else if (crew && s.hands) crew.play(s.hands.clip, s.hands.anchor, s.hands.which, late);
    if (s.device) this.device = s.device;
    if (s.camera) this.camera = s.camera;
    if (s.shock) {
      this.flash = 1;
      this.body.once('ShockJolt');
    }
  }

  /** Puts a device in place at once, for a case that is already under way. */
  private setDevice(device: Device): void {
    FLOATING.slice(0, 8).forEach((n) => this.show(n, false));
    this.airway.replace();
    this.airwayCrew.clear();
    this.device = device;
    DEVICE_PROPS[device].forEach((n) => this.show(n, true));
    DEVICE_CLIPS[device].forEach((n) => this.playProp(n, Infinity));
    if (device === 'mask' || device === 'bag') this.airwayCrew.play('HandMaskGrip', 'mouth', 'l', 1.2);
    this.body.hold(DEVICE_POSE[device], true);
    this.circuitOn = device === 'none' || device === 'bag' ? 0 : 1;
  }

  /** Plays one action on its own; used by the animation preview. */
  play(name: SequenceName): void {
    const track = name === 'drug' ? this.drugs : ['needle', 'padsOn', 'shock'].includes(name) ? this.chest : this.airway;
    track.replace(name);
  }

  startCpr(seconds: number): void {
    this.cprSeconds = seconds;
    if (this.view === 'auto') this.look('cpr', 4);
  }

  private wantedDevice(s: PatientState): Device {
    if (s.isIntubated) return this.device === 'cric' || this.airway.active === 'cric' ? 'cric' : 'tube';
    if (s.isMasked) return 'bag';
    // Room air again means the mask has gone.
    return s.preoxygenated && s.fio2 > 0.4 && !s.isLaryngospasm ? 'mask' : 'none';
  }

  /** Compares the simulator's state with the room and starts what is missing. */
  sync(s: PatientState): void {
    if (!this.started) {
      this.started = true;
      s.airwayInterventions.forEach((i) => this.seen.add(i.id));
      s.activeEffects.forEach((e) => this.seenDrugs.add(e.id));
      this.setDevice(this.wantedDevice(s));
    }
    for (const i of s.airwayInterventions) {
      if (this.seen.has(i.id)) continue;
      this.seen.add(i.id);
      this.act(i.type, i.targetState);
    }
    for (const e of s.activeEffects) {
      if (this.seenDrugs.has(e.id)) continue;
      this.seenDrugs.add(e.id);
      if (e.id && !e.drug.endsWith('_transient')) this.giveDrug(e.drug);
    }
    // Anything that changed without a button: a scripted event, or a viewer
    // who joined late.
    if (!this.airway.busy) this.airway.add(...deviceChange(this.device, this.wantedDevice(s)));

    const b = this.body;
    b.breath = breathPattern(s, this.device);
    b.lids = s.isArrested || s.bis <= 60 ? 1 : s.isParalyzed ? 0.85 : s.bis >= 85 ? 0 : MathUtils.clamp((85 - s.bis) / 25, 0, 1);
    b.awake = s.bis > 75 && !s.isParalyzed && !s.isArrested && s.status === 'alive';
    b.limp = s.isArrested || s.isParalyzed || s.bis <= 60;
    b.fasciculating = s.fasciculations && !s.isArrested;
    b.seizing = s.seizures && !s.isArrested && !s.isParalyzed;
    b.pupilMm = s.isArrested ? 7 : s.pupilSize;
    // Compressions on a beating heart stop soon after the pulse is noticed.
    if (!s.isArrested && this.cprSeconds > 10) this.cprSeconds = 10;
  }

  private act(type: string, target: Partial<PatientState>): void {
    const goTo = (to: Device) => this.airway.replace(...deviceChange(this.device, to));
    switch (type) {
      case 'preoxygenate':
        if (this.device === 'none') goTo('mask');
        break;
      case 'mask_ventilate':
        if (this.device !== 'tube' && this.device !== 'cric') goTo('bag');
        break;
      case 'intubate':
        if (target.isLaryngospasm) this.airway.replace(...(deviceChange(this.device, 'none')), 'intubateFailed');
        else goTo('tube');
        break;
      case 'surgical_airway':
        goTo('cric');
        break;
      case 'needle_decompression':
        this.chest.add('needle');
        break;
      case 'cpr':
        // One press is one two-minute cycle.
        this.startCpr(120);
        break;
      case 'defibrillate':
      case 'cardiovert':
      case 'pace':
        if (!this.padsOn) this.chest.add('padsOn');
        if (type !== 'pace') this.chest.add('shock');
        break;
    }
  }

  private giveDrug(drug: string): void {
    const colour = this.labelColour(drug);
    if (!colour) return;
    const label = this.nodes.get('SyringeLabel') as Mesh | undefined;
    if (label) (label.material as MeshStandardMaterial).color.set(colour);
    this.drugs.replace('drug');
  }

  private look(view: CameraView, seconds: number): void {
    this.lastView = { view, until: this.clock + seconds };
  }

  private world(name: string): Vector3 {
    return this.nodes.get(name)!.getWorldPosition(new Vector3());
  }

  private parkedCircuit(): Vector3 {
    return this.world('CircuitOut').add(new Vector3(0.12, 0.02, 0.22));
  }

  private placeAnchors(): void {
    const q = new Quaternion();
    const p = new Vector3();
    for (const [name, node] of this.anchorNodes) {
      this.body.followers[name].update(p, q);
      node.position.copy(p);
      node.quaternion.copy(q);
      if (name === 'needle' || name === 'padR' || name === 'padL') node.position.add(this.body.chestShift(name, this.shift));
    }
    for (const { down, beyond, anchor, depth } of this.cuts) {
      const node = this.anchorNodes.get(anchor)!;
      const up = new Vector3(0, 1, 0).applyQuaternion(node.quaternion);
      down.setFromNormalAndCoplanarPoint(up, node.position.clone().addScaledVector(up, -depth));
      const headward = new Vector3(0, 0, -1).applyQuaternion(node.quaternion);
      beyond?.setFromNormalAndCoplanarPoint(headward, node.position.clone().addScaledVector(headward, -0.03));
    }
    for (const crew of [this.airwayCrew, this.chestCrew]) {
      const node = this.anchorNodes.get(crew.anchor)!;
      crew.root.position.copy(node.position);
      crew.root.quaternion.copy(node.quaternion);
    }
    this.root.updateMatrixWorld(true);
  }

  update(dt: number, camera: PerspectiveCamera, aspect: number): void {
    this.clock += dt;
    this.airway.update(dt);
    this.chest.update(dt);
    this.drugs.update(dt);
    if (this.nodes.get('PadR')?.visible) this.padsOn = true;

    // CPR stops for pads and shocks, then carries on.
    if (this.chest.active) this.cprPause = 0.3;
    else this.cprPause = Math.max(0, this.cprPause - dt);
    if (this.cprSeconds > 0 && this.cprPause === 0) this.cprSeconds -= dt;
    const cpr = this.cprSeconds > 0 && this.cprPause === 0;
    if (cpr && !this.body.compressing) this.body.cprPhase = 0;
    if (!cpr && this.body.compressing) this.chestCrew.clear();
    this.body.compressing = cpr;

    this.body.update(dt);
    if (cpr) this.chestCrew.scrub('HandsCPR', 'sternum', 'both', this.body.cprPhase);

    // The second hand stays on the bag for as long as the bag is on.
    const bagging = this.device === 'bag';
    if (bagging) {
      this.airwayCrew.scrub('HandBagSqueeze', 'mouth', 'r', this.body.breathPhase);
      const bag = this.nodes.get('BagBody') as Mesh | undefined;
      const phase = this.body.breathPhase;
      const s = phase < 0.34 ? MathUtils.smoothstep(phase, 0, 0.34) : 1 - MathUtils.smoothstep(phase, 0.36, 0.8);
      if (bag?.morphTargetInfluences) bag.morphTargetInfluences[0] = s;
    } else if (this.bagCrewOn) this.airwayCrew.clear('r');
    this.bagCrewOn = bagging;

    this.airwayCrew.update(dt);
    this.chestCrew.update(dt);
    this.mixer.update(dt);

    this.updateRoom(dt);
    this.placeAnchors();
    this.updateHoses(dt);
    this.updateCamera(dt, camera, aspect);
  }

  private updateRoom(dt: number): void {
    const pillow = this.nodes.get('Pillow');
    if (pillow) {
      this.pillow = Math.max(this.body.heldValue('SniffingPosition'), 0.2);
      pillow.scale.y = 0.02 + 0.085 * this.pillow;
    }
    // Bellows sink as the ventilator pushes air into the patient.
    const bellows = this.nodes.get('Bellows');
    if (bellows) {
      const { source, depth } = this.body.breath;
      const want = source === 'ventilator' ? 1 - 0.7 * this.body.volume * Math.min(1.2, depth) : 1;
      bellows.scale.y += (want - bellows.scale.y) * smooth(18, dt);
    }
    this.flash = Math.max(0, this.flash - dt * 2.8);
    const charging = this.chest.active === 'shock' && this.flash === 0;
    const button = this.nodes.get('DefibShockButton') as Mesh | undefined;
    if (button) (button.material as MeshStandardMaterial).emissiveIntensity = this.flash > 0 ? 4 : charging ? (Math.sin(this.clock * 22) > 0 ? 2.5 : 0.3) : 0;
    for (const n of ['PadRMark', 'PadLMark']) {
      const m = (this.nodes.get(n) as Mesh | undefined)?.material as MeshStandardMaterial | undefined;
      m?.emissive.set('#ff8a5c').multiplyScalar(this.flash);
    }
    this.light.position.copy(this.anchorNodes.get('sternum')!.position).y += 0.35;
    this.light.intensity = this.flash * 0.5;
  }

  private updateHoses(dt: number): void {
    // The circuit joins whatever is on the airway. A bag replaces it.
    const port = this.device === 'mask' ? 'MaskPort' : this.device === 'tube' ? 'ETTPort' : this.device === 'cric' ? 'CricPort' : null;
    this.circuitOn += MathUtils.clamp((port ? 1 : 0) - this.circuitOn, -dt * 1.8, dt * 1.1);
    const k = MathUtils.smootherstep(this.circuitOn, 0, 1);
    const parked = this.parkedCircuit();
    if (port) this.circuitEnd.copy(this.world(port));
    const end = parked.lerp(this.circuitEnd, k);
    end.y += Math.sin(k * Math.PI) * 0.12;
    this.circuit[0].set(end, this.world('CircuitOut'));
    this.circuit[1].set(end, this.world('CircuitBack'));

    const pads = !!this.nodes.get('PadR')?.visible;
    this.leads.forEach((h) => { h.mesh.visible = pads; });
    if (pads) {
      const defib = this.world('DefibLead');
      this.leads[0].set(this.world('PadRLead'), defib);
      this.leads[1].set(this.world('PadLLead'), defib);
    }
    this.lines[0].set(this.world('DripLine'), this.world('IVPortUp'));
    const wrist = this.body.bones.hand_l.getWorldPosition(new Vector3());
    const elbow = this.body.bones.lowerarm_l.getWorldPosition(new Vector3());
    const cannula = wrist.lerp(elbow, 0.3).add(new Vector3(0.018, 0.032, 0));
    this.lines[1].set(this.world('IVPortDown'), cannula);
  }

  private updateCamera(dt: number, camera: PerspectiveCamera, aspect: number): void {
    const running = this.chest.active ?? this.airway.active ?? this.drugs.active ?? undefined;
    if (running !== this.filming) {
      this.filming = running;
      this.camera = running ? SEQUENCES[running].camera : 'default';
    }
    if (running) this.look(this.camera, 2.2);
    else if (this.cprSeconds > 0) this.look('cpr', 1.5);
    const auto = this.clock < this.lastView.until ? this.lastView.view : 'default';
    const view: CameraView = this.view === 'auto' ? auto : this.view;
    const a = (n: AnchorName) => this.body.anchors[n].position;
    // [look at, direction from there to the camera, distance]
    const mouth = a('mouth');
    const views: Record<CameraView, [Vector3, Vector3, number]> = {
      default: [mouth.clone().lerp(a('sternum'), 0.35), new Vector3(0.62, 1.15, -0.4), 1.05],
      airway: [mouth.clone().add(new Vector3(-0.01, 0.03, -0.01)), new Vector3(0.95, 0.85, 0.1), 0.68],
      intubation: [mouth.clone().add(new Vector3(0, 0.035, 0.02)), new Vector3(-0.62, 0.36, -0.17), 0.74],
      neck: [a('neck').clone().add(new Vector3(0, 0.05, 0)), new Vector3(-0.38, 0.72, 0.62), 0.74],
      cpr: [a('sternum').clone().add(new Vector3(0, 0.08, 0.02)), new Vector3(-0.5, 0.72, 0.75), 1.15],
      chest: [a('sternum').clone().add(new Vector3(0, 0.05, 0)), new Vector3(0.5, 0.9, 0.75), 1.15],
      drug: [a('iv').clone().add(new Vector3(-0.1, 0, 0)), new Vector3(0.7, 0.75, 0.55), 0.8],
      wide: [new Vector3(0, a('sternum').y - 0.06, a('sternum').z + 0.38), new Vector3(1, 0.95, 0.35), 2.9],
    };
    const [at, from, distance] = views[view];
    // Narrow panels step back so nothing important is cut off.
    const back = Math.max(1, 1.25 / Math.max(aspect, 0.4));
    const eye = at.clone().addScaledVector(from.normalize(), distance * (view === 'wide' ? back : Math.sqrt(back)));
    const k = this.cameraReady ? smooth(2.6, dt) : 1;
    this.cameraReady = true;
    this.position.lerp(eye, k);
    this.target.lerp(at, k);
    camera.position.copy(this.position);
    camera.lookAt(this.target);
    if (camera.aspect !== aspect || camera.fov !== 34) {
      camera.fov = 34;
      camera.aspect = aspect;
      camera.near = 0.05;
      camera.far = 30;
      camera.updateProjectionMatrix();
    }
  }

  dispose(): void {
    this.mixer.stopAllAction();
    this.body.dispose();
    [...this.circuit, ...this.leads, ...this.lines].forEach((h) => h.mesh.geometry.dispose());
  }
}
