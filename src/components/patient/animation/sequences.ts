/* What happens, in order, for each thing a clinician can do. Times in seconds.
 *
 * Clip names are those in public/props/OR_props.glb (equipment and hands) and
 * public/patient/animations/PT_clips.glb (patient). To change the timing of an
 * action, edit it here; to change a movement, edit the builders in
 * tools/animations or the GLB in Blender.
 */
import type { AnchorName } from './ptRig';

/** Which airway device the patient has. */
export type Device = 'none' | 'mask' | 'bag' | 'tube' | 'cric';
export type CameraView = 'default' | 'airway' | 'intubation' | 'neck' | 'chest' | 'cpr' | 'wide' | 'drug';

/** Poses the patient is eased into and held in; 1 is fully in the pose. */
export type HeldPose = 'HeadTilt' | 'SniffingPosition' | 'MouthOpen' | 'TongueSweep';

export interface Step {
  at: number;
  /** Equipment clips to start. */
  play?: string[];
  /** Hands clip, relative to `anchor`. null takes the hands away. */
  hands?: { clip: string; anchor: AnchorName; which: 'l' | 'r' | 'both' } | null;
  show?: string[];
  hide?: string[];
  pose?: Partial<Record<HeldPose, number>>;
  /** Device in place from this moment (circuit, chest and bag follow it). */
  device?: Device;
  shock?: boolean;
  /** Moves the camera part-way through. */
  camera?: CameraView;
}

export interface Sequence {
  camera: CameraView;
  duration: number;
  steps: Step[];
}

const HEAD_FLAT = { HeadTilt: 0, SniffingPosition: 0, MouthOpen: 0, TongueSweep: 0 };
/** Mouth rests slightly open around a tube. */
const AROUND_TUBE = 0.3;

export const SEQUENCES = {
  maskOn: {
    camera: 'airway',
    duration: 1.6,
    steps: [
      { at: 0, show: ['Mask'], hide: ['Bag'], play: ['MaskOn'], pose: { ...HEAD_FLAT, HeadTilt: 1 }, hands: { clip: 'HandMaskGrip', anchor: 'mouth', which: 'l' } },
      { at: 1.2, device: 'mask' },
    ],
  },
  bagOn: {
    camera: 'airway',
    duration: 1.6,
    steps: [
      { at: 0, show: ['Mask', 'Bag'], play: ['MaskOn'], pose: { ...HEAD_FLAT, HeadTilt: 1 }, hands: { clip: 'HandMaskGrip', anchor: 'mouth', which: 'l' } },
      { at: 1.2, device: 'bag' },
    ],
  },
  /** The mask is already held on the face; only the bag joins it. */
  bagJoin: { camera: 'airway', duration: 0.6, steps: [{ at: 0, show: ['Mask', 'Bag'], device: 'bag' }] },
  bagLeave: { camera: 'airway', duration: 0.6, steps: [{ at: 0, hide: ['Bag'], device: 'mask' }] },
  maskOff: {
    camera: 'airway',
    duration: 0.9,
    steps: [
      { at: 0, device: 'none', play: ['MaskOff'], hands: { clip: 'HandMaskRelease', anchor: 'mouth', which: 'l' }, pose: { HeadTilt: 0 } },
      { at: 0.85, hide: ['Mask', 'Bag'], hands: null },
    ],
  },
  intubate: {
    camera: 'intubation',
    duration: 7.4,
    steps: [
      { at: 0, pose: { ...HEAD_FLAT, SniffingPosition: 1 } },
      { at: 0.3, pose: { MouthOpen: 1 } },
      { at: 0.5, show: ['Laryngoscope'], play: ['LaryngoscopeInsert'], hands: { clip: 'HandLaryngoscope', anchor: 'mouth', which: 'l' } },
      { at: 1.4, pose: { TongueSweep: 1 } },
      { at: 1.9, play: ['LaryngoscopeLift'] },
      { at: 2.7, show: ['ETT'], play: ['TubeInsert'], hands: { clip: 'HandTubePass', anchor: 'mouth', which: 'r' } },
      { at: 4.8, play: ['LaryngoscopeRemove'], hands: { clip: 'HandLaryngoscopeRemove', anchor: 'mouth', which: 'l' }, pose: { TongueSweep: 0 } },
      { at: 5.0, pose: { MouthOpen: AROUND_TUBE, SniffingPosition: 0.45 } },
      { at: 5.8, hide: ['Laryngoscope'], hands: null, play: ['CuffInflate'], camera: 'airway' },
      { at: 6.5, device: 'tube' },
    ],
  },
  /** Cords clamp shut: the blade goes in, the tube cannot pass. */
  intubateFailed: {
    camera: 'intubation',
    duration: 5,
    steps: [
      { at: 0, pose: { ...HEAD_FLAT, SniffingPosition: 1 } },
      { at: 0.3, pose: { MouthOpen: 1 } },
      { at: 0.5, show: ['Laryngoscope'], play: ['LaryngoscopeInsert'], hands: { clip: 'HandLaryngoscope', anchor: 'mouth', which: 'l' } },
      { at: 1.4, pose: { TongueSweep: 1 } },
      { at: 1.9, play: ['LaryngoscopeLift'] },
      { at: 3.5, play: ['LaryngoscopeRemove'], hands: { clip: 'HandLaryngoscopeRemove', anchor: 'mouth', which: 'l' }, pose: { MouthOpen: 0, TongueSweep: 0 } },
      { at: 4.5, hide: ['Laryngoscope'], hands: null, pose: { SniffingPosition: 0 } },
    ],
  },
  extubate: {
    camera: 'intubation',
    duration: 3.2,
    steps: [
      { at: 0, device: 'none', play: ['CuffDeflate'] },
      { at: 0.4, pose: { MouthOpen: 0.55 }, hands: { clip: 'HandExtubate', anchor: 'mouth', which: 'r' } },
      { at: 0.9, play: ['TubeRemove'] },
      { at: 2.1, pose: HEAD_FLAT },
      { at: 2.25, hide: ['ETT'], hands: null },
    ],
  },
  cric: {
    camera: 'neck',
    duration: 7.2,
    steps: [
      { at: 0, pose: { ...HEAD_FLAT, HeadTilt: 1 } },
      { at: 0.3, show: ['Scalpel', 'Incision'], play: ['CricCut'], hands: { clip: 'HandsCricCut', anchor: 'neck', which: 'both' } },
      { at: 2.7, hide: ['Scalpel'], show: ['Bougie'], play: ['CricBougie'], hands: { clip: 'HandsCricBougie', anchor: 'neck', which: 'both' } },
      { at: 4.3, show: ['CricTube'], play: ['CricTube'], hands: { clip: 'HandsCricTube', anchor: 'neck', which: 'both' } },
      { at: 7.1, hide: ['Bougie'], hands: null, device: 'cric' },
    ],
  },
  cricOut: { camera: 'neck', duration: 0.8, steps: [{ at: 0, device: 'none', hide: ['CricTube'], pose: HEAD_FLAT }] },
  needle: {
    camera: 'chest',
    duration: 3.6,
    steps: [
      { at: 0.2, show: ['Needle', 'Cannula'], play: ['DecompressionNeedle'], hands: { clip: 'HandNeedle', anchor: 'needle', which: 'r' } },
      { at: 3.4, hide: ['Needle'], hands: null },
    ],
  },
  padsOn: { camera: 'chest', duration: 1.6, steps: [{ at: 0, show: ['PadR', 'PadL'], play: ['PadsOn'] }] },
  shock: { camera: 'wide', duration: 2.4, steps: [{ at: 0, hands: null }, { at: 0.9, shock: true }] },
  drug: {
    camera: 'drug',
    duration: 3.4,
    steps: [{ at: 0, show: ['Syringe'], play: ['SyringePush'] }, { at: 3.3, hide: ['Syringe'] }],
  },
} satisfies Record<string, Sequence>;

export type SequenceName = keyof typeof SEQUENCES;

/** Equipment that belongs to each device, for joining a case part-way through. */
export const DEVICE_PROPS: Record<Device, string[]> = {
  none: [], mask: ['Mask'], bag: ['Mask', 'Bag'], tube: ['ETT'], cric: ['CricTube', 'Incision'],
};
export const DEVICE_POSE: Record<Device, Partial<Record<HeldPose, number>>> = {
  none: HEAD_FLAT,
  mask: { ...HEAD_FLAT, HeadTilt: 1 },
  bag: { ...HEAD_FLAT, HeadTilt: 1 },
  tube: { ...HEAD_FLAT, MouthOpen: AROUND_TUBE, SniffingPosition: 0.45 },
  cric: { ...HEAD_FLAT, HeadTilt: 1 },
};
/** Clips whose last frame is the device in place. */
export const DEVICE_CLIPS: Record<Device, string[]> = {
  none: [], mask: ['MaskOn'], bag: ['MaskOn'], tube: ['TubeInsert', 'CuffInflate'], cric: ['CricTube', 'CricCut'],
};

/** Sequences that take the patient from one device to another. */
export function deviceChange(from: Device, to: Device): SequenceName[] {
  if (from === to) return [];
  if (from === 'cric') return ['cricOut', ...deviceChange('none', to)];
  const masked = from === 'mask' || from === 'bag';
  if (to === 'none') return masked ? ['maskOff'] : from === 'tube' ? ['extubate'] : [];
  if (to === 'mask') return from === 'bag' ? ['bagLeave'] : from === 'tube' ? ['extubate', 'maskOn'] : ['maskOn'];
  if (to === 'bag') return from === 'mask' ? ['bagJoin'] : from === 'tube' ? ['extubate', 'bagOn'] : ['bagOn'];
  if (to === 'tube') return masked ? ['maskOff', 'intubate'] : ['intubate'];
  return masked ? ['maskOff', 'cric'] : from === 'tube' ? ['extubate', 'cric'] : ['cric'];
}
